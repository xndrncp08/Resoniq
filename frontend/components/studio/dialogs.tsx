"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { useQueryClient } from "@tanstack/react-query";
import { useState, type CSSProperties } from "react";
import Dialog from "@/components/app/Dialog";
import { Button, LinkButton } from "@/components/app/ui";
import { inkOn } from "@/components/rig/worlds";
import { useStudio, useStudioStore, type Notify } from "@/components/studio/context";
import { api, errorMessage } from "@/lib/client-api";
import { studioKeys, type StudioOrigin } from "@/lib/queries/studio";
import { EFFECT_DESIGNS, EFFECT_TYPES, MAX_EFFECTS, newEffect, orderEffects, type EffectType } from "@/lib/studio/patch";

const PEDAL_GROUPS: { title: string; types: EffectType[] }[] = [
  { title: "Dynamics", types: ["compressor", "gate"] },
  { title: "Drive", types: ["boost", "overdrive", "distortion", "fuzz"] },
  { title: "Filter and EQ", types: ["wah", "eq"] },
  { title: "Modulation", types: ["chorus", "flanger", "phaser", "tremolo"] },
  { title: "Time", types: ["delay", "reverb"] },
];

/** Every pedal as a tile in its own colour. */
export function AddPedalDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const store = useStudioStore();
  const effects = useStudio((s) => s.patch.effects);
  const device = useStudio((s) => s.device);
  const allowed: EffectType[] = device ? device.effectSlots.filter((slot) => !effects.some((e) => slot.types.includes(e.type))).flatMap((s) => s.types) : [...EFFECT_TYPES];
  const add = (t: EffectType) => {
    const e = newEffect(t);
    store.getState().edit("fx.add", (p) => ({ ...p, effects: orderEffects([...p.effects, e]) }));
    store.getState().selectFx(e.id);
    onClose();
  };
  return (
    <Dialog open={open} title="Add a pedal" onClose={onClose} wide>
      {allowed.length === 0 || effects.length >= MAX_EFFECTS ? (
        <p className="font-body text-sm text-muted">{effects.length >= MAX_EFFECTS ? `The board holds ${MAX_EFFECTS} pedals. Remove one to add another.` : `Every ${device?.name} effect slot is in use.`}</p>
      ) : (
        <div className="space-y-5">
          {PEDAL_GROUPS.map((g) => {
            const types = g.types.filter((t) => allowed.includes(t));
            if (!types.length) return null;
            return (
              <section key={g.title}>
                <h3 className="label-engraved">{g.title}</h3>
                <div className="mt-1.5 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                  {types.map((t) => {
                    const d = EFFECT_DESIGNS[t];
                    return (
                      <button key={t} type="button" onClick={() => add(t)} className="st-pick" style={{ "--paint": d.color, "--ink": inkOn(d.color) } as CSSProperties}>
                        <span>{d.name}</span><small>{d.kind}</small>
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </Dialog>
  );
}

export function NameDialog({ open, title, note, initialName, pending, error, onClose, onSave, withRevisionNote = false }: { open: boolean; title: string; note: string; initialName: string; pending: boolean; error: string | null; onClose: () => void; onSave: (name: string, revisionNote: string | null) => void; withRevisionNote?: boolean }) {
  const [name, setName] = useState(initialName);
  const [revision, setRevision] = useState("");
  return (
    <Dialog open={open} title={title} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); onSave(name.trim() || initialName, revision.trim() || null); }} className="space-y-4">
        <label className="block">
          <span className="label-engraved">Name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} required autoFocus className="panel-inset mt-1.5 h-11 w-full rounded-md px-3 font-body text-base" />
        </label>
        {withRevisionNote && (
          <label className="block">
            <span className="label-engraved">What changed? <span className="font-normal text-muted">(optional, kept in the history)</span></span>
            <input value={revision} onChange={(e) => setRevision(e.target.value)} maxLength={200} placeholder="Darker for the verse; less delay" className="panel-inset mt-1.5 h-11 w-full rounded-md px-3 font-body text-[15px]" />
          </label>
        )}
        <p className="font-body text-[13px] text-muted">{note}</p>
        {error && <p role="alert" className="font-body text-sm text-danger">{error} Your edits are still here.</p>}
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={pending}>{pending ? "Saving…" : "Save"}</Button>
        </div>
      </form>
    </Dialog>
  );
}

const VISIBILITY_TEXT = { PRIVATE: "Private: only you can open it.", UNLISTED: "Unlisted: anyone with the link can open it.", PUBLIC: "Public: listed on Resoniq and your profile." } as const;

export function ShareDialog({ open, origin, onClose, notify }: { open: boolean; origin: StudioOrigin; onClose: () => void; notify: Notify }) {
  const router = useRouter();
  const client = useQueryClient();
  const { data: session } = useSession();
  const [visibility, setVisibility] = useState(origin.visibility ?? "PRIVATE");
  const [busy, setBusy] = useState(false);
  const url = origin.toneId && typeof location !== "undefined" ? `${location.origin}/t/${origin.toneId}` : null;
  async function change(v: "UNLISTED" | "PUBLIC" | "PRIVATE") {
    if (!origin.toneId) return;
    setBusy(true);
    try {
      await api(`/api/tones/${origin.toneId}`, { method: "PATCH", body: { visibility: v } });
      setVisibility(v);
      notify(VISIBILITY_TEXT[v]);
      if (session?.user?.id) void client.invalidateQueries({ queryKey: studioKeys.presets(session.user.id) });
      router.refresh();
    } catch (err) {
      notify(errorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  }
  async function copy() {
    if (!url) return;
    try {
      if (navigator.share && matchMedia("(pointer: coarse)").matches) await navigator.share({ title: origin.name, url });
      else {
        await navigator.clipboard.writeText(url);
        notify("Link copied.");
      }
    } catch (err) {
      // Dismissing the share sheet isn't an error; a blocked clipboard is, so show the link to copy by hand.
      if ((err as Error)?.name !== "AbortError") notify(`This browser wouldn't copy it. The link is ${url}`, "error");
    }
  }
  return (
    <Dialog open={open} title="Share this sound" onClose={onClose}>
      {!origin.toneId ? (
        <p className="font-body text-sm text-muted">Save the sound first; then you can share a link, post it or practise with it. You can also export it as a file from the preset menu.</p>
      ) : !origin.isOwner ? (
        <div className="space-y-3">
          <p className="font-body text-sm text-muted">This is someone else&apos;s sound. Share its tone page; your edits stay yours until you save them as a remix.</p>
          <Button icon="link" onClick={copy}>Copy link</Button>
        </div>
      ) : (
        <div className="space-y-4">
          <p className="font-body text-sm">{VISIBILITY_TEXT[visibility]}</p>
          <div role="radiogroup" aria-label="Who can open it" className="segmented">
            {(["PRIVATE", "UNLISTED", "PUBLIC"] as const).map((v) => (
              <button key={v} type="button" role="radio" aria-checked={visibility === v} disabled={busy} onClick={() => void change(v)} className="capitalize">{v.toLowerCase()}</button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button icon="link" onClick={copy} disabled={visibility === "PRIVATE"}>Copy link</Button>
            <LinkButton href={`/new?tone=${origin.toneId}&category=TONE_COMPARISON`} variant="primary">Post it</LinkButton>
          </div>
          {visibility === "PUBLIC" && <p className="font-body text-[13px] text-muted">Make it your signature sound in <Link href="/settings" className="link">Settings</Link>: it shows on your profile with its amp panel.</p>}
          {visibility === "PRIVATE" && <p className="font-body text-[13px] text-muted">Choose unlisted or public to get a link others can open.</p>}
        </div>
      )}
    </Dialog>
  );
}
