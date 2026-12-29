import { create } from "zustand";
import type { StudioAudio } from "@/lib/studio/audio";
import type { StudioPatch } from "@/lib/studio/patch";

/**
 * Hearing a tone without opening the Studio: the demo riff through the same
 * engine and the same settings the Studio would open with. One rig for the
 * whole app, so pressing play on another tone swaps the sound under the riff
 * instead of starting it again, each as loud as the last. Nothing downloads
 * until the first press.
 */
type Listening = { id: string | null; state: "off" | "starting" | "playing" | "error" };
export const useListening = create<Listening>(() => ({ id: null, state: "off" }));

let building: Promise<StudioAudio> | null = null;
let engine: StudioAudio | null = null;

async function build() {
  const { StudioAudio } = await import("@/lib/studio/audio");
  engine = await StudioAudio.create();
  // The browser paused it, or it stopped answering: say so, and start afresh next time.
  engine.ontrouble = () => {
    void engine?.dispose();
    building = engine = null;
    useListening.setState({ state: "error" });
  };
  return engine;
}

/** Plays a tone, swaps to it if another is playing, or stops it if it's the one playing. */
export async function listen(id: string, patch: StudioPatch) {
  const before = useListening.getState();
  if (before.id === id && before.state !== "error") return hush(id);
  useListening.setState({ id, state: before.state === "playing" ? "playing" : "starting" });
  try {
    const rig = await (building ??= build());
    // Another tone was pressed, or this one stopped, while the engine loaded.
    if (useListening.getState().id !== id) return;
    const swapped = rig.apply(patch, true);
    if (before.state !== "playing") await Promise.all([swapped, rig.play()]);
    if (useListening.getState().id === id) useListening.setState({ state: "playing" });
  } catch {
    building = null;
    if (useListening.getState().id === id) useListening.setState({ state: "error" });
  }
}

/** What `id` stands for has changed (the pick moved on the sound map): if it's playing, the sound changes under the riff. */
export function retune(id: string, patch: StudioPatch) {
  if (useListening.getState().id === id) void engine?.apply(patch, true);
}

/** Stops a tone, if it's the one playing. */
export function hush(id: string) {
  if (useListening.getState().id !== id) return;
  engine?.stopSource();
  useListening.setState({ id: null, state: "off" });
}

/** Output level now, 0–1, from the Studio's own meter. */
export const loudness = () => (engine ? Math.max(0, Math.min(1, 1 + engine.levels().output.rms / 42)) : 0);
