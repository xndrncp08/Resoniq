"use client";

import { useMemo } from "react";
import { logFrequencies, seriesDb } from "@/lib/eq";
import { ampFilters, cabFilters } from "@/lib/studio/dsp";
import type { StudioPatch } from "@/lib/studio/patch";

const W = 800;
const H = 120;
const LO = 40;
const HI = 16000;
const FREQS = logFrequencies(160).filter((f) => f >= LO && f <= HI);
const TOP = 24;
const BOTTOM = -36;
const GRID = [[100, "100 Hz"], [1000, "1 kHz"], [10000, "10 kHz"]] as const;
const x = (hz: number) => (Math.log(hz / LO) / Math.log(HI / LO)) * W;
// Below the floor the line runs off the plot instead of flattening along its edge.
const y = (db: number) => ((TOP - Math.max(BOTTOM * 2, Math.min(TOP, db))) / (TOP - BOTTOM)) * H;

/**
 * What the amp's and cabinet's filters do to each frequency, computed from the
 * same settings the audio engine applies (ampFilters and cabFilters). Drive,
 * pedals and a loaded impulse response aren't filters here, so the caption
 * says they're left out.
 */
export default function ResponseCurve({ patch, impulse = false }: { patch: Pick<StudioPatch, "amp" | "cab">; impulse?: boolean }) {
  const line = useMemo(() => {
    const filters = [...Object.values(ampFilters(patch)), ...(impulse ? [] : Object.values(cabFilters(patch)))];
    return seriesDb(filters, FREQS).map((db, i) => `${i ? "L" : "M"}${x(FREQS[i]).toFixed(1)} ${y(db).toFixed(1)}`).join(" ");
  }, [patch, impulse]);
  return (
    <figure className="font-body text-[13px] text-muted">
      <div className="relative rounded-md bg-bg-0">
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="block h-28 w-full" role="img" aria-label="Frequency response of the amp and cabinet, 40 Hz to 16 kHz">
          <line x1={0} x2={W} y1={y(0)} y2={y(0)} className="stroke-line-strong" vectorEffect="non-scaling-stroke" />
          {GRID.map(([hz]) => <line key={hz} x1={x(hz)} x2={x(hz)} y1={0} y2={H} className="stroke-line" vectorEffect="non-scaling-stroke" />)}
          <path d={line} fill="none" className="stroke-ink" strokeWidth={2} strokeLinejoin="round" vectorEffect="non-scaling-stroke" suppressHydrationWarning />
        </svg>
        {GRID.map(([hz, text]) => <span key={hz} aria-hidden className="legend absolute top-1 pl-1 font-normal text-muted" style={{ left: `${(x(hz) / W) * 100}%` }}>{text}</span>)}
        <span aria-hidden className="legend absolute left-1 font-normal text-muted" style={{ top: `calc(${(y(0) / H) * 100}% - 1.1em)` }}>0 dB</span>
      </div>
      <figcaption className="mt-1.5">Tone of the {impulse ? "amp" : "amp and cabinet"} at these settings, before drive and pedals.</figcaption>
    </figure>
  );
}
