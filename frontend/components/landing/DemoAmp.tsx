"use client";

import { useState } from "react";
import { useStore } from "zustand";
import { Button } from "@/components/app/ui";
import { AmpFace } from "@/components/studio/hardware";
import { useStudioAudio } from "@/components/studio/useStudioAudio";
import { createStudioStore } from "@/lib/stores/studio-store";
import { AMP_DESIGNS, defaultPatch, withAmpModel, type AmpKnob, type AmpModelId, type AmpSwitch } from "@/lib/studio/patch";

const AMPS: AmpModelId[] = ["halcyon", "atlas", "basalt", "prism"];

/** A working amp from the Studio: the same panel and the same audio engine (which downloads on the first Play). */
export default function DemoAmp() {
  const [store] = useState(() => createStudioStore(defaultPatch("halcyon")));
  const patch = useStore(store, (s) => s.patch);
  const { edit } = store.getState();
  const audio = useStudioAudio(store);
  const playing = audio.status.state === "playing";
  const toggle = () => (playing ? audio.stop() : void audio.start("demo"));
  const design = AMP_DESIGNS[patch.amp.model];
  const set = (k: AmpKnob | AmpSwitch, v: number | boolean) => edit(`amp.${k}`, (p) => ({ ...p, amp: { ...p.amp, [k]: v } }));

  return (
    <section aria-label="Try an amp" className="panel px-4 pb-5 pt-4 sm:px-6">
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="primary" icon={playing ? "pause" : "play"} onClick={toggle} disabled={audio.status.state === "starting"} className="min-w-28">{audio.status.state === "starting" ? "Starting…" : playing ? "Stop" : "Play a riff"}</Button>
        <div role="radiogroup" aria-label="Amp" className="segmented scrollbar-none max-w-full overflow-x-auto">
          {AMPS.map((m) => <button key={m} type="button" role="radio" aria-checked={patch.amp.model === m} onClick={() => edit("amp.model", (p) => withAmpModel(p, m))} className="whitespace-nowrap">{AMP_DESIGNS[m].name}</button>)}
        </div>
      </div>
      <div className="my-5"><AmpFace model={patch.amp.model} amp={patch.amp} knobs={design.knobs} switches={design.switches} powered={playing} onKnob={set} onSwitch={set} onPower={toggle} /></div>
      <p role="status" className={`font-body text-sm ${audio.status.state === "error" ? "text-danger" : "text-muted"}`}>{audio.status.message ?? design.voicing}</p>
    </section>
  );
}
