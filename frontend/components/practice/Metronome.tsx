"use client";

import { useRef, useState, type ReactNode } from "react";
import { Button, IconButton } from "@/components/app/ui";
import type { Climb, useClick } from "@/components/practice/useClick";
import { MAX_BPM, MIN_BPM, tappedTempo } from "@/lib/practice";

const CLIMBS: { label: string; climb: Climb | null }[] = [
  { label: "Off", climb: null },
  { label: "+1 BPM every 4 bars", climb: { by: 1, bars: 4 } },
  { label: "+2 BPM every 4 bars", climb: { by: 2, bars: 4 } },
  { label: "+5 BPM every 8 bars", climb: { by: 5, bars: 8 } },
];

/** `children`: the passage being practised, which shares this tempo. */
export default function Metronome({ click, children }: { click: ReturnType<typeof useClick>; children?: ReactNode }) {
  const { bpm, beats, volume, setMetronome, running, beat, climb, setClimb, error } = click;
  const [tempoText, setTempoText] = useState(String(bpm));
  const [shownBpm, setShownBpm] = useState(bpm);
  if (shownBpm !== bpm) {
    // Stored tempo arrived (or tap tempo changed it): keep the text field in step.
    setShownBpm(bpm);
    setTempoText(String(bpm));
  }
  const taps = useRef<number[]>([]);

  function tempo(value: number) {
    const next = Number.isFinite(value) ? Math.max(MIN_BPM, Math.min(MAX_BPM, Math.round(value))) : bpm;
    setMetronome({ bpm: next }); setTempoText(String(next));
  }

  function tap() {
    const now = performance.now();
    taps.current = now - (taps.current.at(-1) ?? 0) > 2000 ? [now] : [...taps.current.slice(-5), now];
    const tempo = tappedTempo(taps.current);
    if (tempo) setMetronome({ bpm: tempo });
  }

  return (
    <section aria-labelledby="pulse-h" className="panel p-5 font-body sm:p-6">
      <h2 id="pulse-h" className={children ? "sr-only" : "head"}>Metronome</h2>
      {children}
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
        <Button variant="primary" icon={running ? "pause" : "play"} onClick={running ? click.stop : click.start} className="flex-1" aria-label={running ? "Stop metronome" : "Start metronome"}>{running ? "Stop" : "Start"}</Button>
        <Button onClick={tap}>Tap tempo</Button>
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3 text-sm text-muted">
        <label className="flex items-center gap-2">Beats <select value={beats} onChange={(e) => setMetronome({ beats: Number(e.target.value) })} className="h-9 rounded-md px-2 text-ink">{[2, 3, 4, 5, 6, 7].map((n) => <option key={n}>{n}</option>)}</select></label>
        <label className="flex items-center gap-2">Speed up <select value={CLIMBS.findIndex((c) => c.climb?.by === climb?.by && c.climb?.bars === climb?.bars)} onChange={(e) => setClimb(CLIMBS[Number(e.target.value)].climb)} className="h-9 rounded-md px-2 text-ink">{CLIMBS.map((c, i) => <option key={c.label} value={i}>{c.label}</option>)}</select></label>
        <label className="flex min-w-40 flex-1 items-center gap-2">Volume <input type="range" min="0" max="1" step="0.05" value={volume} onChange={(e) => setMetronome({ volume: Number(e.target.value) })} className="min-w-0 flex-1" /></label>
      </div>
      <p className="mt-4 text-[13px] text-muted">The first beat is accented. It stops when you leave this tab.</p>
      {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
    </section>
  );
}
