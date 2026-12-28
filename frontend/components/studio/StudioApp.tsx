"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import Dialog from "@/components/app/Dialog";
import { IconButton } from "@/components/app/ui";
import { useUnsavedChanges } from "@/components/app/UnsavedChanges";
import Chain from "@/components/studio/Chain";
import Desk from "@/components/studio/Desk";
import Stage from "@/components/studio/Stage";
import Toolbar from "@/components/studio/Toolbar";
import ResponseCurve from "@/components/studio/ResponseCurve";
import { StoreContext, useStudio, useStudioStore, type Notify } from "@/components/studio/context";
import { AddPedalDialog, NameDialog, ShareDialog } from "@/components/studio/dialogs";
import { useStudioAudio } from "@/components/studio/useStudioAudio";
import ToneDnaPanel from "@/components/tone/ToneDnaPanel";
import ToneHistory from "@/components/tone/ToneHistory";
import { api, errorMessage } from "@/lib/client-api";
import { studioKeys, useSaveStudio, type SaveMode, type StudioOrigin } from "@/lib/queries/studio";
import { usePreferences, usePreferencesHydration } from "@/lib/stores/preferences";
import { createStudioStore, hasUnsavedWork, isDirty } from "@/lib/stores/studio-store";
import type { StudioDevice } from "@/lib/studio/devices";
import { patchFromTone } from "@/lib/studio/from-tone";
import { soundFromHash } from "@/lib/studio/handoff";
import { AMP_DESIGNS, type StudioPatch } from "@/lib/studio/patch";
import "@/components/studio/studio.css";

// ── Shortcuts ──────────────────────────────────────────────────────────

function Shortcuts({ onSave, toggle }: { onSave: () => void; toggle: () => void }) {
  const store = useStudioStore();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      const typing = el.closest("input, textarea, select, [contenteditable=true]");
      const mod = e.metaKey || e.ctrlKey;
      const s = store.getState();
      if (mod && e.key.toLowerCase() === "z" && !typing) { e.preventDefault(); if (e.shiftKey) s.redo(); else s.undo(); return; }
      if (mod && e.key.toLowerCase() === "y" && !typing) { e.preventDefault(); s.redo(); return; }
      if (mod && e.key.toLowerCase() === "s") { e.preventDefault(); onSave(); return; }
      if (typing || mod || e.altKey || el.getAttribute("role") === "slider" || el.closest("[role=dialog]")) return;
      if (e.key === "1") s.setView("amp");
      else if (e.key === "2") s.setView("cab");
      else if (e.key === "3") s.setView("fx");
      else if (e.key.toLowerCase() === "c") s.switchSlot(s.active === "A" ? "B" : "A");
      else if (e.key === " " && !el.closest("button")) { e.preventDefault(); toggle(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [store, onSave, toggle]);
  return null;
}

// ── The studio ─────────────────────────────────────────────────────────

export type StudioAppProps = {
  initial: { studio: StudioPatch | null; declared: import("@/types/rig").RigSpec | null; inferred: import("@/types/tone").RecipeCore | null };
  origin: StudioOrigin;
  context?: ReactNode;
  /** Arrived here straight after saving this sound for the first time. */
  justSaved?: boolean;
};

export default function StudioApp({ initial, origin, context, justSaved = false }: StudioAppProps) {
  const opened = useMemo(() => patchFromTone(initial), [initial]);
  const [store] = useState(() => createStudioStore(opened.patch, opened.device as StudioDevice | null));
  return (
    <StoreContext.Provider value={store}>
      <Studio origin={origin} from={opened.from} context={context} justSaved={justSaved} />
    </StoreContext.Provider>
  );
}

type Dialogs = { kind: "save"; mode: SaveMode; name: string } | { kind: "rename" } | { kind: "share" } | { kind: "add" } | { kind: "similar"; patch: StudioPatch } | { kind: "history" } | null;

function Studio({ origin, from, context, justSaved }: { origin: StudioOrigin; from: string; context?: ReactNode; justSaved: boolean }) {
  const store = useStudioStore();
  const router = useRouter();
  const client = useQueryClient();
  const { data: session } = useSession();
  const userId = session?.user?.id ?? null;
  usePreferencesHydration();
  const audio = useStudioAudio(store, usePreferences((s) => s.matchLoudness));
  const { warm } = audio;
  // People open the Studio to press Play: have the engine ready once the page has settled.
  useEffect(() => {
    const t = setTimeout(warm, 2500);
    return () => clearTimeout(t);
  }, [warm]);
  const view = useStudio((s) => s.view);
  const device = useStudio((s) => s.device);
  const dirty = useStudio(isDirty);
  const unsavedWork = useStudio(hasUnsavedWork);
  const patch = useStudio((s) => s.patch);
  const [dialog, setDialog] = useState<Dialogs>(null);
  const [tuning, setTuning] = useState(false);
  const [renaming, setRenaming] = useState<{ pending: boolean; error: string | null }>({ pending: false, error: null });
  const [notice, setNotice] = useState<{ text: string; tone: "ok" | "error"; at: number } | null>(null);
  const [savedTone, setSavedTone] = useState<{ id: string; name: string; created: boolean } | null>(() => (justSaved && origin.toneId ? { id: origin.toneId, name: origin.name, created: true } : null));
  const notify: Notify = (text, tone = "ok") => setNotice({ text, tone, at: Date.now() });
  // The flag only says what just happened; a reload shouldn't repeat it.
  useEffect(() => {
    if (!justSaved) return;
    const url = new URL(location.href);
    url.searchParams.delete("saved");
    history.replaceState(history.state, "", url);
  }, [justSaved]);
  // A sound built on the landing page arrives in the address, never reaching the server. It lands as an edit, so undo goes back to a fresh start.
  useEffect(() => {
    const sound = soundFromHash(location.hash);
    if (!sound) return;
    store.getState().load(sound);
    history.replaceState(history.state, "", location.pathname + location.search);
  }, [store]);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), notice.tone === "error" ? 9000 : 5000);
    return () => clearTimeout(t);
  }, [notice]);
  const save = useSaveStudio(userId ?? "");
  const powered = audio.status.state === "playing";

  // Closing the tab, following a link or opening another sound asks first. A sound you own saves in place from the prompt.
  const canUpdate = !!userId && origin.isOwner && !!origin.toneId;
  useUnsavedChanges({
    dirty: unsavedWork,
    label: "your studio sound",
    save: canUpdate ? async () => {
      const p = store.getState().patch;
      await save.mutateAsync({ patch: p, origin, mode: "update", name: origin.name });
      store.getState().markSaved(p);
    } : undefined,
  });

  // The amp's power switch: stop, or start again from the last source (a file needs picking again, so the demo stands in).
  const togglePower = () => (powered ? audio.stop() : void audio.start(audio.status.source && audio.status.source !== "file" ? audio.status.source : "demo"));
  const requestSave = (mode: SaveMode, name?: string) => {
    if (!userId) return router.push(`/login?callbackUrl=${encodeURIComponent(location.pathname + location.search)}`);
    save.reset();
    setDialog({ kind: "save", mode, name: name ?? (mode === "update" ? origin.name : origin.toneId ? `${origin.name} (studio)` : "My studio sound") });
  };
  async function rename(name: string) {
    if (!origin.toneId) return;
    setRenaming({ pending: true, error: null });
    try {
      await api(`/api/tones/${origin.toneId}`, { method: "PATCH", body: { name } });
      if (userId) void client.invalidateQueries({ queryKey: studioKeys.presets(userId) });
      setRenaming({ pending: false, error: null });
      setDialog(null);
      notify(`Renamed to “${name}”.`);
      router.refresh();
    } catch (err) {
      setRenaming({ pending: false, error: errorMessage(err) });
    }
  }
  const impulse = !!audio.impulse && patch.cab.on;
  const addPedal = () => setDialog({ kind: "add" });

  return (
    <div className="studio bleed -mb-28 -mt-6 md:-mb-16 md:-mt-8">
      <Shortcuts onSave={() => requestSave(origin.isOwner && origin.toneId ? "update" : "new")} toggle={togglePower} />
      <Toolbar origin={origin} signedIn={!!userId} onSave={requestSave} onRename={() => { setRenaming({ pending: false, error: null }); setDialog({ kind: "rename" }); }} onShare={() => setDialog({ kind: "share" })} onSimilar={() => setDialog({ kind: "similar", patch: store.getState().patch })} onHistory={() => setDialog({ kind: "history" })} notify={notify} />
      {(context || from === "analysis" || from === "rig" || device) && (
        <p className="flex flex-wrap gap-x-4 px-4 pb-2 text-sm text-[#c9c5bd] sm:px-6">
          <span>{from === "analysis" ? "Started from Resoniq's analysis." : from === "rig" ? "Started from the creator's declared rig." : device ? `${device.name} preset.` : origin.name}</span>
          {context}
        </p>
      )}
      {savedTone && (
        // What to do with a sound once it's saved: the rest of Resoniq, one tap away.
        <div role="status" className="flex flex-wrap items-center gap-x-5 gap-y-1 bg-[#4fd3b8] px-4 py-2 text-sm font-semibold text-[#0b2620] sm:px-6 [&_a]:underline [&_a]:underline-offset-2 [&_button]:text-[#0b2620]">
          <p className="mr-auto">Saved {savedTone.name} <span className="font-normal">{savedTone.created ? "to your tones, private until you share it." : "with your changes."}</span></p>
          <Link href={`/new?tone=${savedTone.id}&category=TONE_COMPARISON`}>Post it</Link>
          <Link href={`/practice?tone=${savedTone.id}`}>Practice with it</Link>
          <Link href={`/t/${savedTone.id}`}>Tone page</Link>
          <IconButton icon="close" label="Dismiss" onClick={() => setSavedTone(null)} size={32} />
        </div>
      )}
      <div aria-live="polite" role="status">
        {notice && <p className={`px-4 py-2 text-sm font-semibold sm:px-6 ${notice.tone === "error" ? "bg-[#fff] text-[#a3122a]" : "bg-[#2b2926] text-white"}`}>{notice.text}</p>}
      </div>
      <Chain onAdd={addPedal} />
      <section aria-label={view === "amp" ? "Amp" : view === "cab" ? "Cabinet" : "Pedal"}>
        <Stage audio={audio} powered={powered} tuning={tuning && powered} onTuned={() => setTuning(false)} onPower={togglePower} onAdd={addPedal} notify={notify} />
      </section>
      <div className="st-notes">
        <div className="xl:hidden"><ResponseCurve patch={patch} impulse={impulse} spectrum={powered ? audio.spectrum : null} /></div>
        {view === "amp" && <p className="max-w-[68ch] text-[15px]">{device ? `Edits the preset's ${device.name} settings, within what the hardware has.` : AMP_DESIGNS[patch.amp.model].voicing}</p>}
        {device && <ul className="space-y-1 text-[13px]">{device.caveats.map((c) => <li key={c}>{c}</li>)}</ul>}
        <details>
          <summary>What you&apos;re hearing, and what&apos;s only drawn</summary>
          <div className="mt-3 grid max-w-4xl gap-x-10 gap-y-3 md:grid-cols-2">
            <p>
              <strong>Real audio, processed in your browser:</strong> input and output gain, a noise gate driven by a level detector, every pedal in the order shown, the amp as two waveshaper stages
              with tone-stack filters voiced per design, a filter cabinet re-voiced by speaker, mic type and placement (or your own IR by convolution), then a safety limiter. With Match on, a sound you switch to
              is played through a few seconds of the same music first, too fast to hear, and set to the same loudness; its saved settings don&apos;t change. The tone curve is drawn from those same filters,
              and the valves, the speaker cones and the light in the leads follow the level coming out.
            </p>
            <p>
              <strong>Only drawn:</strong> the coverings, grilles, handles and cables. Every knob, switch, footswitch, lamp and the power switch is wired to the sound, and so is the mic.
              None of it models a real amplifier, pedal or speaker, and a hardware preset will sound different on the device.
            </p>
          </div>
        </details>
      </div>
      <Desk audio={audio} impulse={impulse} tuning={tuning} onTune={setTuning} />
      <p className="sr-only">Keyboard: 1 amp, 2 cabinet, 3 pedals, C compare A and B, Space play or stop, Command or Control Z undo, Shift Command Z redo, Command S save.</p>
      <Dialog open={dialog?.kind === "similar"} title="Similar sounds" onClose={() => setDialog(null)} wide>
        {dialog?.kind === "similar" && <ToneDnaPanel patch={dialog.patch} />}
      </Dialog>
      <Dialog open={dialog?.kind === "history"} title="History" onClose={() => setDialog(null)} wide>
        {dialog?.kind === "history" && userId && origin.toneId && (
          <ToneHistory
            userId={userId}
            toneId={origin.toneId}
            dirty={dirty}
            onHear={(v) => {
              store.getState().loadInto(store.getState().active === "A" ? "B" : "A", v.patch);
              setDialog(null);
              notify(`The version from ${new Date(v.createdAt).toLocaleString()} is in ${store.getState().active === "A" ? "B" : "A"}. Press it (or C) to hear it against what you have now.`);
            }}
            onRestored={(tone) => {
              const p = patchFromTone(tone).patch;
              store.getState().load(p);
              store.getState().markSaved(store.getState().patch);
              setDialog(null);
              notify("Restored. The version you replaced is still in the history.");
              router.refresh();
            }}
          />
        )}
      </Dialog>
      <AddPedalDialog open={dialog?.kind === "add"} onClose={() => setDialog(null)} />
      <ShareDialog key={`share-${dialog?.kind === "share"}`} open={dialog?.kind === "share"} origin={origin} onClose={() => setDialog(null)} notify={notify} />
      <NameDialog
        key={dialog?.kind === "rename" ? "rename" : "rename-closed"}
        open={dialog?.kind === "rename"}
        title="Rename this sound"
        note="Renames the saved sound everywhere it appears."
        initialName={origin.name}
        pending={renaming.pending}
        error={renaming.error}
        onClose={() => setDialog(null)}
        onSave={(name) => void rename(name)}
      />
      <NameDialog
        key={dialog?.kind === "save" ? `save-${dialog.mode}-${dialog.name}` : "save-closed"}
        open={dialog?.kind === "save"}
        title={dialog?.kind === "save" && dialog.mode === "update" ? "Save changes" : "Save as a new sound"}
        note={dialog?.kind === "save" && dialog.mode === "update" ? "Updates this sound in place. The previous settings stay in its history." : "New sounds are private until you choose to share them."}
        initialName={dialog?.kind === "save" ? dialog.name : ""}
        pending={save.isPending}
        error={save.error ? errorMessage(save.error) : null}
        onClose={() => setDialog(null)}
        withRevisionNote={dialog?.kind === "save" && dialog.mode === "update"}
        onSave={(name, revisionNote) => {
          if (dialog?.kind !== "save") return;
          const p = store.getState().patch;
          save.mutate(
            { patch: p, origin, mode: dialog.mode, name, revisionNote },
            {
              onSuccess: ({ id, name: saved }) => {
                store.getState().markSaved(p);
                setDialog(null);
                setSavedTone({ id, name: saved, created: id !== origin.toneId });
                if (id !== origin.toneId) router.replace(`/studio?tone=${id}&saved=1`);
                else router.refresh();
              },
            },
          );
        }}
      />
    </div>
  );
}
