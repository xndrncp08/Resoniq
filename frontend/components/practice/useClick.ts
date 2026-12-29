"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { MAX_BPM, startClickTrack } from "@/lib/practice";
import { usePreferences, usePreferencesHydration } from "@/lib/stores/preferences";

/** Speed up by itself: `by` BPM every `bars` bars. */
export type Climb = { by: number; bars: number };

/**
 * The practice room's click. Tempo, meter and volume persist on this device;
 * whether it's running stays with the page. Changing the tempo never breaks
 * the beat. `top` is as fast as it climbs by itself.
 */
export function useClick(top = MAX_BPM) {
  usePreferencesHydration();
  const { bpm, beats, volume } = usePreferences((s) => s.metronome);
  const setMetronome = usePreferences((s) => s.setMetronome);
  const [running, setRunning] = useState(false);
  const [beat, setBeat] = useState(-1);
  const [climb, setClimb] = useState<Climb | null>(null);
  const [error, setError] = useState("");
  const context = useRef<AudioContext | null>(null);
  const track = useRef<ReturnType<typeof startClickTrack> | null>(null);

  const now = useEffectEvent(() => ({ bpm, beats, volume }));
  const onBeat = useEffectEvent((b: number, bar: number) => {
    setBeat(b);
    if (climb && b === 0 && bar > 0 && bar % climb.bars === 0 && bpm < top) setMetronome({ bpm: Math.min(top, bpm + climb.by) });
  });
  useEffect(() => {
    if (!running || !context.current) return;
    const t = startClickTrack(context.current, now(), (b, bar) => onBeat(b, bar));
    track.current = t;
    return () => { t.stop(); track.current = null; };
  }, [running]);
  useEffect(() => { track.current?.set({ bpm, beats, volume }); }, [bpm, beats, volume]);

  useEffect(() => {
    const hide = () => { if (document.hidden) { setRunning(false); setBeat(-1); } };
    document.addEventListener("visibilitychange", hide);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      void context.current?.close();
    };
  }, []);

  function start() {
    try {
      context.current ??= new AudioContext();
      void context.current.resume().catch(() => { setError("Audio could not start. Try pressing Start again."); setRunning(false); });
      setError("");
      setRunning(true);
    } catch {
      setError("This browser cannot start Web Audio. The loop player still works.");
    }
  }
  const stop = () => { setRunning(false); setBeat(-1); };

  return { bpm, beats, volume, setMetronome, running, beat, climb, setClimb, error, start, stop };
}
