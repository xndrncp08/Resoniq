"use client";

import { useEffect, useMemo, useRef } from "react";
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

const BANDS = 96;

/** The output's spectrum, drawn straight to a canvas on the curve's own frequency axis. */
function Spectrum({ read }: { read: (out: Float32Array<ArrayBuffer>) => number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!, g = canvas.getContext("2d")!;
    const bins = new Float32Array(2048), held = new Float32Array(BANDS);
    const edge = (i: number) => LO * (HI / LO) ** (i / BANDS);
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (!w) return;
      const px = Math.min(devicePixelRatio, 2);
      if (canvas.width !== Math.round(w * px)) { canvas.width = Math.round(w * px); canvas.height = Math.round(h * px); }
      const hz = read(bins);
      g.setTransform(px, 0, 0, px, 0, 0);
      g.clearRect(0, 0, w, h);
      if (!hz) return;
      g.fillStyle = "#4fd3b8";
      for (let i = 0; i < BANDS; i++) {
        let loudest = -120;
        for (let k = Math.max(1, Math.floor(edge(i) / hz)); k <= Math.ceil(edge(i + 1) / hz) && k < bins.length; k++) loudest = Math.max(loudest, bins[k]);
        // Music falls about 3 dB an octave; tipping that back up makes an even sound look even.
        const v = Math.max(0, Math.min(1, (loudest + 3 * Math.log2(edge(i) / 1000) + 84) / 66));
        held[i] = v > held[i] ? v : held[i] * 0.9;
        g.fillRect((i / BANDS) * w, h * (1 - held[i]), w / BANDS - 1, h * held[i]);
      }
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [read]);
  return <canvas ref={ref} aria-hidden className="absolute inset-0 h-full w-full opacity-70" />;
}

/**
 * What the amp's and cabinet's filters do to each frequency, computed from the
 * same settings the audio engine applies (ampFilters and cabFilters). Drive,
 * pedals and a loaded impulse response aren't filters here, so the caption
 * says they're left out. While there's sound, its live spectrum is behind it.
 */
export default function ResponseCurve({ patch, impulse = false, spectrum = null }: { patch: Pick<StudioPatch, "amp" | "cab">; impulse?: boolean; spectrum?: ((out: Float32Array<ArrayBuffer>) => number) | null }) {
  const line = useMemo(() => {
    const filters = [...Object.values(ampFilters(patch)), ...(impulse ? [] : Object.values(cabFilters(patch)))];
    return seriesDb(filters, FREQS).map((db, i) => `${i ? "L" : "M"}${x(FREQS[i]).toFixed(1)} ${y(db).toFixed(1)}`).join(" ");
  }, [patch, impulse]);
  return (
    <figure className="curve">
      <div className="curve-plot">
        {spectrum && <Spectrum read={spectrum} />}
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="relative block h-full w-full" role="img" aria-label="Frequency response of the amp and cabinet, 40 Hz to 16 kHz">
          <line x1={0} x2={W} y1={y(0)} y2={y(0)} stroke="#6d675d" vectorEffect="non-scaling-stroke" />
          {GRID.map(([hz]) => <line key={hz} x1={x(hz)} x2={x(hz)} y1={0} y2={H} stroke="#38342e" vectorEffect="non-scaling-stroke" />)}
          <path d={line} fill="none" stroke="#fff" strokeWidth={2.5} strokeLinejoin="round" vectorEffect="non-scaling-stroke" suppressHydrationWarning />
        </svg>
        {GRID.map(([hz, text]) => <span key={hz} aria-hidden data-end={hz === 10000 || undefined} className="curve-mark" style={{ left: `${(x(hz) / W) * 100}%` }}>{text}</span>)}
        <span aria-hidden className="curve-mark" style={{ top: `calc(${(y(0) / H) * 100}% - 1.1em)` }}>0 dB</span>
      </div>
      <figcaption><b>White</b> is the tone of the {impulse ? "amp" : "amp and cabinet"}, before drive and pedals. <b className="text-signal">Green</b> is what comes out.</figcaption>
    </figure>
  );
}
