"use client";

import { useEffect, useRef, useState } from "react";
import { Button, IconButton } from "@/components/app/ui";
import { MAX_BPM, MIN_BPM, startClickTrack, tappedTempo } from "@/lib/practice";
import { usePreferences, usePreferencesHydration } from "@/lib/stores/preferences";

export default function Metronome() {
  // Tempo, meter and volume persist on this device; play state stays with this page.
  usePreferencesHydration();
  const { bpm, beats, volume } = usePreferences((s) => s.metronome);
  const setMetronome = usePreferences((s) => s.setMetronome);
  const [tempoText, setTempoText] = useState(String(bpm));
  const [shownBpm, setShownBpm] = useState(bpm);
  if (shownBpm !== bpm) {
    // Stored tempo arrived (or tap tempo changed it): keep the text field in step.
    setShownBpm(bpm);
    setTempoText(String(bpm));
  }
  const [running, setRunning] = useState(false);
  const [beat, setBeat] = useState(-1);
  const [error, setError] = useState("");
  const context = useRef<AudioContext | null>(null);
  const taps = useRef<number[]>([]);

  function tempo(value: number) {
    const next = Number.isFinite(value) ? Math.max(MIN_BPM, Math.min(MAX_BPM, Math.round(value))) : bpm;
    setMetronome({ bpm: next }); setTempoText(String(next));
  }

  useEffect(() => {
    if (!running || !context.current) return;
    return startClickTrack(context.current, bpm, beats, volume, setBeat);
  }, [running, bpm, beats, volume]);

  useEffect(() => {
    const hide = () => { if (document.hidden) { setRunning(false); setBeat(-1); } };
    document.addEventListener("visibilitychange", hide);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      void context.current?.close();
    };
  }, []);

  function toggle() {
    if (running) { setRunning(false); setBeat(-1); return; }
    try {
      context.current ??= new AudioContext();
      void context.current.resume().catch(() => { setError("Audio could not start. Try pressing Start again."); setRunning(false); });
      setError("");
      setRunning(true);
    } catch {
      setError("This browser cannot start Web Audio. The loop player still works.");
    }
  }

  function tap() {
    const now = performance.now();
    taps.current = now - (taps.current.at(-1) ?? 0) > 2000 ? [now] : [...taps.current.slice(-5), now];
    const tempo = tappedTempo(taps.current);
    if (tempo) setMetronome({ bpm: tempo });
  }

  return (
    <section aria-labelledby="pulse-h" className="panel p-5 font-body sm:p-6">
      <h2 id="pulse-h" className="head">Metronome</h2>
      <div className="mt-2 flex items-center justify-between gap-2">
        <IconButton icon="chevron-left" label="Slower by 1 BPM" onClick={() => tempo(bpm - 1)} size={44} />
        <label className="flex items-baseline gap-2">
          <input aria-label="Tempo in BPM" type="number" min={MIN_BPM} max={MAX_BPM} value={tempoText} onChange={(e) => setTempoText(e.target.value)} onBlur={(e) => tempo(e.target.value ? e.target.valueAsNumber : bpm)} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} className="w-[1.55em] bg-transparent text-right !text-[min(8rem,28vw)] !leading-none font-black tabular-nums [font-variation-settings:'wdth'_62] [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none" />
          <span className="text-sm text-muted">BPM</span>
        </label>
        <IconButton icon="chevron-right" label="Faster by 1 BPM" onClick={() => tempo(bpm + 1)} size={44} />
      </div>
      <label className="mt-3 block"><span className="sr-only">Tempo</span><input type="range" min={MIN_BPM} max={MAX_BPM} value={bpm} onChange={(e) => tempo(Number(e.target.value))} className="h-6 w-full" /></label>
      {/* One lamp per beat; the one sounding now lights up. */}
      <div className="mt-4 flex gap-1.5" aria-hidden="true">{Array.from({ length: beats }, (_, i) => <span key={i} className={`h-9 flex-1 rounded-md ${running && beat === i ? (i === 0 ? "bg-amber" : "bg-signal") : i === 0 ? "bg-line-strong" : "bg-surface-3"}`} />)}</div>
      <div className="mt-5 flex gap-2">
        <Button variant="primary" icon={running ? "pause" : "play"} onClick={toggle} className="flex-1" aria-label={running ? "Stop metronome" : "Start metronome"}>{running ? "Stop" : "Start"}</Button>
        <Button onClick={tap}>Tap tempo</Button>
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3 text-sm text-muted">
        <label className="flex items-center gap-2">Beats <select value={beats} onChange={(e) => setMetronome({ beats: Number(e.target.value) })} className="h-9 rounded-md px-2 text-ink">{[2, 3, 4, 5, 6, 7].map((n) => <option key={n}>{n}</option>)}</select></label>
        <label className="flex min-w-40 flex-1 items-center gap-2">Volume <input type="range" min="0" max="1" step="0.05" value={volume} onChange={(e) => setMetronome({ volume: Number(e.target.value) })} className="min-w-0 flex-1" /></label>
      </div>
      <p className="mt-4 text-[13px] text-muted">The first beat is accented. It stops when you leave this tab.</p>
      {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
    </section>
  );
}
