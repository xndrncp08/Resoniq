"use client";

import { useEffect, useRef } from "react";
import { useSound } from "@/components/landing/Sound";
import { MODES, StringMotion } from "@/lib/studio/strings";

const POINTS = 64;
/** How far, in pixels, the string follows a pointer before it slips off. */
const SLIP = 46;

/** One string across the end of the page, still plugged in to whatever you built. Purely an extra: the chord buttons play the same notes. */
export default function LastString() {
  const svg = useRef<SVGSVGElement>(null);
  const { pluck, turnStrings } = useSound();
  useEffect(() => {
    const el = svg.current!, path = el.querySelector("path")!;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const string = new StringMotion(5, 1.1);
    let raf = 0, last = 0, from: number | null = null;
    const draw = () => {
      const w = el.clientWidth, mid = el.clientHeight / 2;
      let d = "";
      for (let i = 0; i <= POINTS; i++) {
        const s = i / POINTS;
        let y = 0;
        for (let n = 0; n < MODES; n++) y += string.shape[n] * Math.sin((n + 1) * Math.PI * s);
        d += `${i ? "L" : "M"}${(s * w).toFixed(1)} ${(mid + y * (reduced ? 0.2 : 1)).toFixed(2)}`;
      }
      path.setAttribute("d", d);
    };
    const tick = (now: number) => {
      const moving = string.update(Math.min(0.05, (now - last) / 1000));
      last = now;
      draw();
      raf = moving ? requestAnimationFrame(tick) : 0;
    };
    const wake = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); } };
    const here = (e: MouseEvent) => { const r = el.getBoundingClientRect(); return { at: (e.clientX - r.left) / r.width, off: e.clientY - r.top - r.height / 2 }; };
    const snap = (v: number) => { string.release(); pluck(0, v); wake(); };
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return; // a finger here is scrolling; it can tap
      const { at, off } = here(e);
      if (string.held || (from !== null && from * off <= 0 && from !== off)) {
        string.hold(at, Math.max(-SLIP, Math.min(SLIP, off)));
        if (Math.abs(off) >= SLIP) snap(0.8); else wake();
      }
      from = off;
    };
    const tap = (e: MouseEvent) => { const { at, off } = here(e); if (Math.abs(off) < SLIP) { turnStrings(true); string.hold(at, SLIP * 0.7); snap(0.8); } };
    const leave = () => { if (string.held) { string.release(); wake(); } from = null; };
    draw();
    const size = new ResizeObserver(draw);
    size.observe(el);
    el.addEventListener("pointermove", move);
    el.addEventListener("click", tap);
    el.addEventListener("pointerleave", leave);
    el.addEventListener("pointercancel", leave);
    return () => { cancelAnimationFrame(raf); size.disconnect(); el.removeEventListener("pointermove", move); el.removeEventListener("click", tap); el.removeEventListener("pointerleave", leave); el.removeEventListener("pointercancel", leave); };
  }, [pluck, turnStrings]);
  return <svg ref={svg} aria-hidden className="last-string"><path fill="none" stroke="currentColor" strokeWidth="6" strokeLinejoin="round" /></svg>;
}
