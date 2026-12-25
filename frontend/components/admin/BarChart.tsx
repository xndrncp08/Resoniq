"use client";

import { useState } from "react";

type Point = { day: string; value: number };

const fmtDay = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en", { month: "short", day: "numeric", timeZone: "UTC" });

/**
 * One measure per chart (small multiples, never two axes): daily bars in
 * one neutral tone, the scale's top value, a hover readout, and a table for screen readers.
 */
export default function BarChart({ title, data, unit = "" }: { title: string; data: Point[]; unit?: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...data.map((d) => d.value));
  const nice = Math.pow(10, Math.floor(Math.log10(max)));
  const top = Math.ceil(max / nice) * nice;
  const total = data.reduce((s, d) => s + d.value, 0);
  const shown = hover !== null ? data[hover] : null;

  return (
    <figure className="border-t border-line pt-3 font-body">
      <figcaption className="mb-3 flex items-baseline justify-between gap-3">
        <span className="text-sm font-semibold">{title}</span>
        <span className="text-[13px] tabular-nums text-muted">
          {shown ? <><span className="text-ink">{shown.value.toLocaleString()}{unit}</span> on {fmtDay(shown.day)}</> : <>{total.toLocaleString()}{unit} in {data.length} days</>}
        </span>
      </figcaption>
      <p aria-hidden className="text-right text-[13px] leading-5 tabular-nums text-muted">{top.toLocaleString()}</p>
      <div role="img" aria-label={`${title}: ${total} over ${data.length} days`} className="flex h-28 items-end gap-0.5 border-b border-t border-b-line-strong border-t-line" onMouseLeave={() => setHover(null)}>
        {/* Each column is the full height, so a short bar is still easy to point at. */}
        {data.map((d, i) => <span key={d.day} onMouseEnter={() => setHover(i)} className="flex h-full min-w-0 flex-1 items-end"><span className={`w-full rounded-t-sm ${hover === i ? "bg-ink" : "bg-muted"}`} style={{ height: `${(d.value / top) * 100}%` }} /></span>)}
      </div>
      <p aria-hidden className="mt-1 flex justify-between text-[13px] text-muted"><span>{fmtDay(data[0]?.day ?? "")}</span><span>{fmtDay(data[data.length - 1]?.day ?? "")}</span></p>
      <table className="sr-only">
        <caption>{title}</caption>
        <thead><tr><th>Day</th><th>Value</th></tr></thead>
        <tbody>{data.map((d) => <tr key={d.day}><td>{d.day}</td><td>{d.value}</td></tr>)}</tbody>
      </table>
    </figure>
  );
}
