"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { useStore } from "zustand";
import Icon from "@/components/icons/Icon";
import { useStudioAudio } from "@/components/studio/useStudioAudio";
import { createStudioStore } from "@/lib/stores/studio-store";
import { defaultPatch, newEffect, type StudioPatch } from "@/lib/studio/patch";
import { stringHz, type ChordName } from "@/lib/studio/strings";

/** What the page is plugged into before anyone touches it: a clean amp, a little spring reverb, four pedals waiting. */
function openingPatch(): StudioPatch {
  const p = defaultPatch("halcyon");
  const pedals = (["overdrive", "fuzz", "chorus", "delay"] as const).map((t) => ({ ...newEffect(t, t), on: false }));
  const spring = { ...newEffect("reverb", "reverb"), voice: "Spring", params: { decay: 4, mix: 2.2 } };
  return { ...p, amp: { ...p.amp, gain: 3.4, treble: 5.6, master: 6 }, cab: { ...p.cab, model: "1x12-open" }, effects: [...pedals, spring] };
}

function useSoundValue() {
  const [store] = useState(() => createStudioStore(openingPatch()));
  const audio = useStudioAudio(store);
  const { strike, start, stop, wake, readOutput } = audio;
  // Strings stay silent until someone asks to hear them: moving a mouse should never make a noise by surprise.
  const [stringsOn, setStringsOn] = useState(false);
  const on = useRef(false);
  const [chord, setChordState] = useState<ChordName>("Em");
  const fretted = useRef<ChordName>("Em");
  const setChord = useCallback((c: ChordName) => { fretted.current = c; setChordState(c); }, []);
  const turnStrings = useCallback((v: boolean) => { on.current = v; setStringsOn(v); }, []);
  const pluck = useCallback((i: number, velocity: number) => {
    if (on.current) strike(stringHz(fretted.current, i), velocity, i).catch(() => {});
  }, [strike]);
  /** Output level, 0–1, from the same meter the Studio shows. */
  const level = useCallback(() => Math.max(0, Math.min(1, (readOutput().rms + 46) / 34)), [readOutput]);
  const playing = audio.status.state === "playing";
  const toggle = useCallback(() => (playing ? stop() : void start("demo")), [playing, start, stop]);
  return useMemo(() => ({ store, status: audio.status, playing, toggle, stringsOn, turnStrings, pluck, wake, chord, setChord, level }), [store, audio.status, playing, toggle, stringsOn, turnStrings, pluck, wake, chord, setChord, level]);
}

const SoundContext = createContext<ReturnType<typeof useSoundValue> | null>(null);

/** One amp for the whole page: whatever you change at one stop, you hear at the next. */
export function Sound({ children }: { children: ReactNode }) {
  return <SoundContext.Provider value={useSoundValue()}>{children}</SoundContext.Provider>;
}
export function useSound() {
  const v = useContext(SoundContext);
  if (!v) throw new Error("useSound outside <Sound>");
  return v;
}
export const usePatch = () => useStore(useSound().store, (s) => s.patch);

/** Starts and stops the riff. The same button at every stop, so there's always something to listen to. */
export function PlayRiff() {
  const { playing, toggle, status } = useSound();
  return (
    <button type="button" onClick={toggle} disabled={status.state === "starting"} className="key key-play" data-live={playing || undefined}>
      {playing ? <span aria-hidden className="size-3.5 rounded-[2px] bg-current" /> : <Icon name="play" size={18} />}
      {playing ? "Stop" : "Play the riff"}
    </button>
  );
}
