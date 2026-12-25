"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type RefObject } from "react";
import { canDrawRig } from "@/components/rig/support";
import type { StudioLook, StudioRig } from "@/components/studio/scene";
import type { StudioPatch } from "@/lib/studio/patch";

export function useMedia(query: string) {
  return useSyncExternalStore(
    (changed) => { const m = matchMedia(query); m.addEventListener("change", changed); return () => m.removeEventListener("change", changed); },
    () => matchMedia(query).matches,
    () => false,
  );
}

/** Scrolls a row sideways, and only sideways, until its current item shows. */
export function useKeepInView(row: RefObject<HTMLElement | null>, current: unknown) {
  useEffect(() => {
    const box = row.current?.getBoundingClientRect();
    const item = row.current?.querySelector(':is([aria-checked="true"]:not([role="switch"]), [aria-pressed="true"])')?.getBoundingClientRect();
    if (!box || !item) return;
    if (item.left < box.left + 24 || item.right > box.right - 24) row.current?.scrollBy({ left: item.left - box.left - (box.width - item.width) / 2, behavior: "instant" });
  }, [row, current]);
}

type Spot = [x: number, y: number, r: number];

/** Keeps the page's controls on top of the 3D ones: the scene says where each is, and whichever element has that name moves there. */
export function createGrips() {
  const spots = new Map<string, Spot>();
  const els = new Map<string, HTMLElement>();
  const refs = new Map<string, (el: HTMLElement | null) => void>();
  const put = (el: HTMLElement, [x, y, r]: Spot) => {
    el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
    el.style.setProperty("--r", `${r}px`);
    el.dataset.placed = "";
  };
  return {
    place(key: string, x: number, y: number, r: number) {
      const spot: Spot = [x, y, r], el = els.get(key);
      spots.set(key, spot);
      if (el) put(el, spot);
    },
    /** The size of a control on screen, in pixels. */
    size: (key: string) => spots.get(key)?.[2] ?? 0,
    ref(key: string) {
      let ref = refs.get(key);
      if (!ref) refs.set(key, (ref = (el) => {
        if (!el) return void els.delete(key);
        els.set(key, el);
        const spot = spots.get(key);
        if (spot) put(el, spot);
      }));
      return ref;
    },
  };
}
export type Grips = ReturnType<typeof createGrips>;

/** The live 3D rig: downloaded once the page is up, and dropped again if the browser can't keep it. */
export function useRig({ host, patch, look, level, place, off }: { host: RefObject<HTMLElement | null>; patch: StudioPatch; look: StudioLook; level: () => number; place: Grips["place"]; off: boolean }) {
  const [mode, setMode] = useState<"loading" | "live" | "flat">("loading");
  const rig = useRef<StudioRig | null>(null);
  const now = useRef({ patch, look });
  useEffect(() => {
    now.current = { patch, look };
    rig.current?.update(patch, look);
  }, [patch, look]);
  useEffect(() => {
    if (off) { queueMicrotask(() => setMode("flat")); return; }
    const set = host.current!;
    let cancelled = false, idle = 0;
    let cleanup = () => {};
    const load = async () => {
      // Waits for a quiet moment too: a browser's first look at the graphics card can take a third of a second.
      if (!canDrawRig()) return setMode("flat");
      const { createStudioRig } = await import("@/components/studio/scene");
      if (cancelled) return;
      const canvas = document.createElement("canvas");
      set.append(canvas);
      let made: StudioRig | null = null;
      const drop = () => { made?.dispose(); made = null; rig.current = null; canvas.remove(); };
      cleanup = drop;
      try {
        made = await createStudioRig({ canvas, host: set, ...now.current, reduced: matchMedia("(prefers-reduced-motion: reduce)").matches, level, place, onLost() { drop(); setMode("flat"); } });
      } catch {
        drop();
        if (!cancelled) setMode("flat");
        return;
      }
      if (cancelled) return drop();
      rig.current = made;
      made.update(now.current.patch, now.current.look);
      setMode("live");
    };
    if (typeof requestIdleCallback === "function") idle = requestIdleCallback(() => void load(), { timeout: 600 });
    else idle = window.setTimeout(() => void load(), 60);
    const seen = new IntersectionObserver(([e]) => rig.current?.setVisible(e.isIntersecting));
    seen.observe(set);
    return () => {
      cancelled = true;
      if (typeof cancelIdleCallback === "function") cancelIdleCallback(idle);
      else clearTimeout(idle);
      seen.disconnect();
      cleanup();
    };
  }, [host, level, place, off]);
  return mode;
}
