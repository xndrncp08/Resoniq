import { create } from "zustand";
import type { StudioAudio } from "@/lib/studio/audio";
import type { StudioPatch } from "@/lib/studio/patch";

/**
 * Hearing a tone without opening the Studio: the demo riff through the same
 * engine and the same settings the Studio would open with. One rig for the
 * whole app, so pressing play on another tone swaps the sound under the riff
 * instead of starting it again. Nothing downloads until the first press.
 */
type Listening = { id: string | null; state: "off" | "starting" | "playing" | "error" };
export const useListening = create<Listening>(() => ({ id: null, state: "off" }));

type Rig = { engine: StudioAudio; riff: AudioBuffer };
let building: Promise<Rig> | null = null;
let rig: Rig | null = null;

async function build(): Promise<Rig> {
  const [{ StudioAudio }, { demoRiff }] = await Promise.all([import("@/lib/studio/audio"), import("@/lib/studio/dsp")]);
  const engine = await StudioAudio.create();
  const data = demoRiff(engine.ctx.sampleRate);
  const riff = engine.ctx.createBuffer(1, data.length, engine.ctx.sampleRate);
  riff.copyToChannel(data, 0);
  return (rig = { engine, riff });
}

/** Plays a tone, swaps to it if another is playing, or stops it if it's the one playing. */
export async function listen(id: string, patch: StudioPatch) {
  const before = useListening.getState();
  if (before.id === id && before.state !== "error") return hush(id);
  useListening.setState({ id, state: before.state === "playing" ? "playing" : "starting" });
  try {
    const { engine, riff } = await (building ??= build());
    // Another tone was pressed, or this one stopped, while the engine loaded.
    if (useListening.getState().id !== id) return;
    engine.apply(patch);
    if (before.state !== "playing") await engine.play(riff);
    if (useListening.getState().id === id) useListening.setState({ state: "playing" });
  } catch {
    building = null;
    if (useListening.getState().id === id) useListening.setState({ state: "error" });
  }
}

/** Stops a tone, if it's the one playing. */
export function hush(id: string) {
  if (useListening.getState().id !== id) return;
  rig?.engine.stopSource();
  useListening.setState({ id: null, state: "off" });
}

/** Output level now, 0–1, from the Studio's own meter. */
export const loudness = () => (rig ? Math.max(0, Math.min(1, 1 + rig.engine.levels().output.rms / 42)) : 0);
