"use client";

import { useRouter } from "next/navigation";
import { memo, useEffect, useMemo, useRef, useState, useTransition, type PointerEvent } from "react";
import "@/components/tone/sound-map.css";
import "@/components/tone/tile.css";
import { Button, Spinner } from "@/components/app/ui";
import ListenButton from "@/components/tone/ListenButton";
import { retune } from "@/lib/listen";
import { describeSpot, DRIVES, nearestFirst, spotParam, type Spot } from "@/lib/sound-map";
import type { StudioPatch } from "@/lib/studio/patch";

type Point = Spot & { id: string; name: string };
const ID = "sound-map";
/** Where the pick waits before anyone moves it. */
const REST: Spot = { x: 50, y: 50 };
const clamp = (v: number) => Math.max(0, Math.min(100, v));

/** One dot per place, bigger where several tones share it. */
const Dots = memo(function Dots({ points }: { points: Point[] }) {
  const places = new Map<string, Spot & { n: number }>();
  for (const { x, y } of points) places.set(`${x},${y}`, { x, y, n: (places.get(`${x},${y}`)?.n ?? 0) + 1 });
  return <g className="sound-dots">{[...places].map(([key, p]) => <circle key={key} cx={`${p.x}%`} cy={`${100 - p.y}%`} r={3.5 + Math.sqrt(p.n - 1) * 1.6} />)}</g>;
});

/**
 * Browse tones by how they sound: drag the pick, and the closest ones line up
 * below. With the sound playing, it changes as the pick moves. `query` is the
 * page's other filters; `spot` and `nearest` are what the server answered with.
 */
export default function SoundMap({ points, spot, nearest, query }: { points: Point[]; spot: Spot | null; nearest: { name: string; patch: StudioPatch } | null; query: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [pick, setPick] = useState<Spot | null>(spot);
  const [held, setHeld] = useState(false);
  const pad = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // Back, forward and Clear change the address: follow it.
  const at = spot && spotParam(spot);
  const [shownFor, setShownFor] = useState(at);
  if (shownFor !== at) {
    setShownFor(at);
    if (!held) setPick(spot);
  }
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => { if (nearest) retune(ID, nearest.patch); }, [nearest]);

  const go = (to: Spot | null) => {
    clearTimeout(timer.current);
    if ((to && spotParam(to)) === at) return;
    const params = new URLSearchParams(query);
    if (to) params.set("sound", spotParam(to));
    startTransition(() => router.replace(`/tones?${params}`, { scroll: false }));
  };
  /** Moves the pick now; the list follows when it settles. */
  const move = (to: Spot, settle = 220) => {
    setPick(to);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => go(to), settle);
  };
  const under = (e: { clientX: number; clientY: number }): Spot => {
    const box = pad.current!.querySelector("svg")!.getBoundingClientRect();
    return { x: clamp(((e.clientX - box.left) / box.width) * 100), y: clamp((1 - (e.clientY - box.top) / box.height) * 100) };
  };
  const grab = (e: PointerEvent) => {
    // A finger on the field may be scrolling the page: there, a tap places the pick and only the pick itself drags.
    if (e.button !== 0 || (e.pointerType === "touch" && !(e.target as Element).closest(".sound-pick"))) return;
    pad.current!.setPointerCapture(e.pointerId);
    setHeld(true);
    move(under(e));
  };
  const drop = (e: PointerEvent) => {
    if (!held) return;
    setHeld(false);
    go(under(e));
  };

  const shown = pick ?? REST;
  const close = useMemo(() => (pick ? nearestFirst(points, pick).slice(0, 8) : []), [points, pick]);
  return (
    <section aria-labelledby="map-h" className="mb-8 font-body">
      <div className="mb-3 flex min-h-11 flex-wrap items-center gap-x-4 gap-y-2">
        <h2 id="map-h" className="head max-sm:flex-1" aria-live="polite">{pick ? describeSpot(pick) : "Find a sound"}</h2>
        <p className="mr-auto min-w-0 truncate text-sm text-muted max-sm:order-last max-sm:basis-full">{!pick ? "Drag the pick. The closest tones line up below." : close[0] ? `Closest: ${close[0].name}` : "No tones match these filters."}</p>
        {pending && <Spinner className="text-muted" />}
        {pick && <Button size="sm" variant="ghost" onClick={() => { setPick(null); go(null); }}>Clear</Button>}
        {nearest && <ListenButton id={ID} name={nearest.name} patch={nearest.patch} label />}
      </div>
      <div
        ref={pad} className="sound-pad" onPointerDown={grab} onPointerMove={(e) => held && move(under(e))} onPointerUp={drop} onPointerCancel={() => setHeld(false)}
        onClick={(e) => { if ((e.nativeEvent as globalThis.PointerEvent).pointerType === "touch" && !(e.target as Element).closest(".sound-pick")) { const to = under(e); setPick(to); go(to); } }}
      >
        <svg aria-hidden>
          <Dots points={points} />
          {close.map((p) => <circle key={p.id} className="sound-near" cx={`${p.x}%`} cy={`${100 - p.y}%`} r={6} />)}
        </svg>
        <span aria-hidden className="sound-end top-2">Spacious</span>
        <span aria-hidden className="sound-end bottom-2">Dry</span>
        <span className="sound-pick" data-held={held || undefined} style={{ left: `calc(1.5rem + (100% - 3rem) * ${shown.x / 100})`, top: `calc(2.25rem + (100% - 4.5rem) * ${1 - shown.y / 100})` }}>
          <svg viewBox="0 0 64 64" aria-hidden><path d="M32 60C24 60 6 32 6 17 6 7 20 4 32 4s26 3 26 13c0 15-18 43-26 43Z" fill="currentColor" stroke="#fff" strokeWidth="3" /><circle cx="32" cy="24" r="4" fill="#fff" /></svg>
        </span>
        {/* The same two directions for a keyboard or a screen reader. */}
        <label className="sr-only">Drive<input type="range" min={0} max={100} step={5} value={Math.round(shown.x)} aria-valuetext={describeSpot(shown)} onChange={(e) => move({ ...shown, x: Number(e.target.value) }, 400)} /></label>
        <label className="sr-only">Space<input type="range" min={0} max={100} step={5} value={Math.round(shown.y)} aria-valuetext={describeSpot(shown)} onChange={(e) => move({ ...shown, y: Number(e.target.value) }, 400)} /></label>
      </div>
      <div className="sound-axis" role="group" aria-label="Jump to">
        {DRIVES.map((d, i) => {
          const on = !!pick && pick.x <= d.upTo && (i === 0 || pick.x > DRIVES[i - 1].upTo);
          return <button key={d.name} type="button" aria-pressed={on} onClick={() => { const to = { x: d.at, y: shown.y }; setPick(to); go(to); }}>{d.name}</button>;
        })}
      </div>
    </section>
  );
}
