"use client";

import { useEffect, useRef, useState } from "react";
import type { Audio } from "@/components/studio/context";
import { nearestNote } from "@/lib/studio/tuner";

const IN_TUNE = 3;

/** Listens to the raw input with the output muted, and fills the stage with the note. */
export default function Tuner({ audio, onDone }: { audio: Audio; onDone: () => void }) {
  const { pitch, silence } = audio;
  const needle = useRef<HTMLSpanElement>(null);
  const [heard, setHeard] = useState<{ name: string; octave: number; state: "flat" | "sharp" | "in" } | null>(null);
  useEffect(() => {
    silence(true);
    let smooth = 0, last = "", lost = 0;
    const timer = setInterval(() => {
      const hz = pitch();
      if (!hz) { if (++lost === 20) { last = ""; setHeard(null); } return; }
      lost = 0;
      const n = nearestNote(hz);
      const name = `${n.name}${n.octave}`;
      smooth = last.startsWith(name) ? smooth + (n.cents - smooth) * 0.35 : n.cents;
      if (needle.current) needle.current.style.transform = `translateX(${Math.max(-50, Math.min(50, smooth))}cqw)`;
      const state = Math.abs(smooth) <= IN_TUNE ? "in" : smooth < 0 ? "flat" : "sharp";
      if (last !== name + state) { last = name + state; setHeard({ name: n.name, octave: n.octave, state }); }
    }, 50);
    return () => { clearInterval(timer); silence(false); };
  }, [pitch, silence]);
  return (
    <section aria-label="Tuner" className="st-tuner" data-state={heard?.state}>
      <p role="status" className="st-note">{heard ? <>{heard.name}<sub>{heard.octave}</sub></> : <span className="st-wait">Play one string</span>}</p>
      <div aria-hidden className="st-cents"><i /><span ref={needle} hidden={!heard} /></div>
      <p className="st-verdict">{!heard ? "The output is muted while you tune." : heard.state === "in" ? "In tune" : heard.state === "flat" ? "Flat: tighten the string" : "Sharp: loosen the string"}</p>
      <button type="button" className="st-key" onClick={onDone}>Done</button>
    </section>
  );
}
