"use client";

import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import Icon from "@/components/icons/Icon";
import { Button, IconButton, LinkButton } from "@/components/app/ui";
import { useConfirmLeave } from "@/components/app/UnsavedChanges";
import { useStudio, useStudioStore, type Notify } from "@/components/studio/context";
import { factoryOf, hasUnsavedWork, isDirty } from "@/lib/stores/studio-store";
import { FACTORY_PRESETS, MAX_PRESET_FILE_BYTES, presetFile, readPresetFile } from "@/lib/studio/patch";
import { presetsQuery, savedTonesQuery, type SaveMode, type StudioOrigin } from "@/lib/queries/studio";

/** Factory starting points and your saved sounds; prev/next step through them. */
function PresetBar({ origin }: { origin: StudioOrigin }) {
  const store = useStudioStore();
  const device = useStudio((s) => s.device);
  const router = useRouter();
  const { data: session } = useSession();
  const userId = session?.user?.id ?? null;
  const mine = useQuery({ ...presetsQuery(userId ?? ""), enabled: !!userId });
  const saved = useQuery({ ...savedTonesQuery(userId ?? ""), enabled: !!userId });
  const options = [
    ...(device ? [] : FACTORY_PRESETS.map((f) => ({ value: `factory:${f.id}`, label: f.name, group: "Factory" }))),
    ...(mine.data ?? []).map((p) => ({ value: `tone:${p.id}`, label: p.name, group: "Your sounds" })),
    ...(saved.data ?? []).filter((t) => !mine.data?.some((p) => p.id === t.id)).map((t) => ({ value: `tone:${t.id}`, label: t.name, group: "Saved" })),
  ];
  const current = origin.toneId ? `tone:${origin.toneId}` : "";
  const factory = useStudio((s) => factoryOf(s.patch));
  // A factory sound tried over a saved one is what's playing, until it's undone or saved.
  const dirty = useStudio(isDirty);
  const value = dirty && factory ? `factory:${factory}` : current;
  const confirmLeave = useConfirmLeave();

  async function choose(v: string) {
    // Opening another sound replaces this one: ask if it has unsaved changes.
    if (!(await confirmLeave())) return;
    if (v.startsWith("factory:")) {
      const f = FACTORY_PRESETS.find((x) => `factory:${x.id}` === v);
      if (f) store.getState().load(f.patch, f.id);
    } else if (v === current) {
      store.getState().reset();
    } else if (v.startsWith("tone:")) {
      router.push(`/studio?tone=${v.slice(5)}`);
    }
  }
  const idx = options.findIndex((o) => o.value === value);
  const step = (d: number) => options.length && choose(options[(idx + d + options.length) % options.length].value);
  return (
    <div className="flex min-w-0 flex-1 items-center">
      <IconButton icon="chevron-left" label="Previous preset" onClick={() => step(-1)} size={36} className="max-sm:hidden" />
      <label className="min-w-0 flex-1 lg:max-w-80">
        <span className="sr-only">Preset</span>
        <select value={value} onChange={(e) => choose(e.target.value)} className="h-10 w-full truncate rounded-lg bg-[#2b2926] px-3 text-[15px] font-bold text-white">
          {!value && <option value="">{origin.name}</option>}
          {current && !options.some((o) => o.value === current) && <option value={current}>{origin.name}</option>}
          {["Factory", "Your sounds", "Saved"].filter((g) => options.some((o) => o.group === g)).map((g) => (
            <optgroup key={g} label={g}>{options.filter((o) => o.group === g).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</optgroup>
          ))}
        </select>
      </label>
      <IconButton icon="chevron-right" label="Next preset" onClick={() => step(1)} size={36} className="max-sm:hidden" />
    </div>
  );
}

/** Everything about a preset that isn't a constant need: revert, copy A to B, rename, files, sharing. */
function PresetMenu({ origin, signedIn, dirty, active, onCopySide, onRevert, onRename, onDuplicate, onShare, onSimilar, onHistory, notify }: { origin: StudioOrigin; signedIn: boolean; dirty: boolean; active: "A" | "B"; onCopySide: () => void; onRevert: () => void; onRename: () => void; onDuplicate: () => void; onShare: () => void; onSimilar: () => void; onHistory: () => void; notify: Notify }) {
  const store = useStudioStore();
  const confirmLeave = useConfirmLeave();
  const [open, setOpen] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);

  function exportFile() {
    const blob = new Blob([presetFile(origin.name, store.getState().patch)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${origin.name.replace(/[^\w-]+/g, "-").replace(/^-|-$/g, "").toLowerCase() || "studio-sound"}.resoniq.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    notify(`Exported “${origin.name}” as a file.`);
  }
  async function importFile(f: File | undefined) {
    if (!f) return;
    try {
      if (f.size > MAX_PRESET_FILE_BYTES) throw new Error("That file is too large to be a studio preset.");
      const { name, patch } = readPresetFile(await f.text());
      if (!(await confirmLeave())) return;
      store.getState().load(patch);
      notify(`Loaded “${name ?? f.name}”. It isn't saved until you save it.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : "That file couldn't be read.", "error");
    } finally {
      if (file.current) file.current.value = "";
    }
  }
  const owner = signedIn && origin.isOwner && !!origin.toneId;
  const items = [
    { id: "revert", text: "Revert changes", icon: "undo", hidden: !dirty },
    { id: "side", text: `Copy ${active} to ${active === "A" ? "B" : "A"}`, icon: "compare" },
    { id: "rename", text: "Rename…", icon: "edit", hidden: !owner },
    { id: "history", text: "History…", icon: "clock", hidden: !owner },
    { id: "duplicate", text: "Duplicate…", icon: "copy" },
    { id: "import", text: "Import preset file…", icon: "upload" },
    { id: "export", text: "Export preset file", icon: "download" },
    { id: "share", text: "Share…", icon: "share" },
    { id: "similar", text: "Find similar sounds", icon: "search" },
  ] as const;
  const run = (id: (typeof items)[number]["id"]) => {
    setOpen(false);
    if (id === "revert") onRevert();
    else if (id === "side") onCopySide();
    else if (id === "rename") onRename();
    else if (id === "history") onHistory();
    else if (id === "duplicate") onDuplicate();
    else if (id === "import") file.current?.click();
    else if (id === "export") exportFile();
    else if (id === "similar") onSimilar();
    else onShare();
  };
  return (
    <div ref={root} className="relative" onKeyDown={(e) => e.key === "Escape" && setOpen(false)}>
      <IconButton icon="more" label="Preset actions" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)} size={36} />
      <input ref={file} type="file" accept=".json,application/json" className="hidden" onChange={(e) => void importFile(e.target.files?.[0])} />
      {open && (
        <div role="menu" className="absolute right-0 top-10 z-30 w-60 rounded-xl bg-[#2b2926] p-1.5 shadow-panel">
          {items.filter((i) => !("hidden" in i && i.hidden)).map((i) => (
            <button key={i.id} type="button" role="menuitem" onClick={() => run(i.id)} className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left font-body text-sm text-[#e8e5de] hover:bg-[#45413b] hover:text-white">
              <Icon name={i.icon} size={15} /> {i.text}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function Toolbar({ origin, signedIn, onSave, onRename, onShare, onSimilar, onHistory, notify }: { origin: StudioOrigin; signedIn: boolean; onSave: (mode: SaveMode, name?: string) => void; onRename: () => void; onShare: () => void; onSimilar: () => void; onHistory: () => void; notify: Notify }) {
  const store = useStudioStore();
  const active = useStudio((s) => s.active);
  const canUndo = useStudio((s) => s.past.length > 0);
  const canRedo = useStudio((s) => s.future.length > 0);
  const dirty = useStudio(isDirty);
  const { undo, redo, switchSlot, copyToOther, reset } = store.getState();
  const owner = origin.isOwner && !!origin.toneId;
  // Your own sound: whether it matches what's stored. Anything else: whether there's something to lose.
  const unsavedWork = useStudio(hasUnsavedWork);
  const unsaved = owner ? dirty : unsavedWork;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2 sm:px-6">
      <h1 className="st-title max-sm:sr-only">Amp Studio</h1>
      <PresetBar origin={origin} />
      <div className="flex items-center gap-1 max-sm:order-last max-sm:-mx-2 max-sm:w-full">
        <span className={`mr-2 font-body max-sm:order-last max-sm:ml-auto text-sm font-semibold ${unsaved ? "text-[#f7b500]" : "text-[#c9c5bd]"}`} aria-live="polite">{unsaved ? "Unsaved" : owner ? "Saved" : ""}</span>
        <IconButton icon="undo" label="Undo (⌘Z)" onClick={undo} disabled={!canUndo} size={36} className="disabled:opacity-40" />
        <IconButton icon="undo" label="Redo (⇧⌘Z)" onClick={redo} disabled={!canRedo} size={36} className="-scale-x-100 disabled:opacity-40" />
        <div role="group" aria-label="Compare" className="st-seg mx-1">
          {(["A", "B"] as const).map((slot) => (
            <button key={slot} type="button" aria-pressed={active === slot} onClick={() => switchSlot(slot)} title="Compare two versions (C)">{slot}</button>
          ))}
        </div>
        <PresetMenu origin={origin} signedIn={signedIn} dirty={dirty} active={active} onCopySide={() => { copyToOther(); notify(`Copied ${active} to ${active === "A" ? "B" : "A"}.`); }} onRevert={reset} onRename={onRename} onDuplicate={() => onSave("new", `${origin.name} (copy)`)} onShare={onShare} onSimilar={onSimilar} onHistory={onHistory} notify={notify} />
      </div>
      <span className="flex shrink-0 gap-2">
        {signedIn ? (
          <>
            <Button size="sm" variant={owner ? "secondary" : "primary"} onClick={() => onSave("new")}>{origin.toneId && !origin.isOwner ? "Save as remix" : "Save as…"}</Button>
            {owner && <Button size="sm" variant="primary" onClick={() => onSave("update")} disabled={!dirty}>Save</Button>}
          </>
        ) : (
          <LinkButton href="/login?callbackUrl=/studio" size="sm" variant="primary">Sign in to save</LinkButton>
        )}
      </span>
    </div>
  );
}
