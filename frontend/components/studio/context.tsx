"use client";

import { createContext, useContext, useMemo } from "react";
import { useStore } from "zustand";
import type { useStudioAudio } from "@/components/studio/useStudioAudio";
import type { StudioState, StudioStore } from "@/lib/stores/studio-store";
import { AMP_DESIGNS, type AmpKnob, type AmpSwitch, type Effect } from "@/lib/studio/patch";

export const StoreContext = createContext<StudioStore | null>(null);
export function useStudio<T>(select: (s: StudioState) => T) {
  const store = useContext(StoreContext);
  if (!store) throw new Error("Studio store missing");
  return useStore(store, select);
}
export function useStudioStore() {
  return useContext(StoreContext)!;
}

export type Audio = ReturnType<typeof useStudioAudio>;
export type Notify = (text: string, tone?: "ok" | "error") => void;

export const db = (v: number) => `${v > 0 ? "+" : ""}${v.toFixed(1)} dB`;

export function useAmpControls(): { knobs: { key: AmpKnob; label: string }[]; switches: { key: AmpSwitch; label: string }[] } {
  const model = useStudio((s) => s.patch.amp.model);
  const device = useStudio((s) => s.device);
  return useMemo(() => (device ? { knobs: device.ampKnobs, switches: [] } : { knobs: AMP_DESIGNS[model].knobs, switches: AMP_DESIGNS[model].switches }), [model, device]);
}

/** Every edit to one effect goes through here. */
export function useFxEdit() {
  const store = useStudioStore();
  return (id: string, key: string, change: (e: Effect) => Effect) =>
    store.getState().edit(`fx.${id}.${key}`, (p) => ({ ...p, effects: p.effects.map((e) => (e.id === id ? change(e) : e)) }));
}
