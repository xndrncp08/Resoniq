"use client";

import { useEffect, useRef } from "react";
import Icon from "@/components/icons/Icon";
import { Spinner } from "@/components/app/ui";
import { hush, listen, loudness, useListening } from "@/lib/listen";
import type { StudioPatch } from "@/lib/studio/patch";

/** Plays Resoniq's demo riff through a tone, live. `label` adds the words beside the icon. */
export default function ListenButton({ id, name, patch, label = false }: { id: string; name: string; patch: StudioPatch; label?: boolean }) {
  const state = useListening((s) => (s.id === id ? s.state : "off"));
  const button = useRef<HTMLButtonElement>(null);
  const playing = state === "playing";
  useEffect(() => () => hush(id), [id]);
  useEffect(() => {
    const el = button.current;
    if (!playing || !el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = requestAnimationFrame(function draw() {
      el.style.setProperty("--level", loudness().toFixed(2));
      frame = requestAnimationFrame(draw);
    });
    return () => { cancelAnimationFrame(frame); el.style.removeProperty("--level"); };
  }, [playing]);
  const words = state === "error" ? "Try again" : playing ? "Stop" : "Hear it";
  return (
    <>
      <button ref={button} type="button" className="hear tap-clean" data-word={label || undefined} data-playing={playing || undefined} aria-label={`${words}: ${name}`} title="Resoniq's demo riff through these settings" onClick={() => void listen(id, patch)}>
        {state === "starting" ? <Spinner size={16} /> : <Icon name={state === "error" ? "alert" : playing ? "pause" : "play"} size={20} />}
        {label && words}
      </button>
      {label && state === "error" && <span role="alert" className="font-body text-sm">Audio couldn&apos;t start in this browser.</span>}
    </>
  );
}
