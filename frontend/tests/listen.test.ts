import { beforeEach, describe, expect, it, vi } from "vitest";
import { defaultPatch } from "@/lib/studio/patch";

const engine = {
  ctx: { sampleRate: 48000, createBuffer: () => ({ copyToChannel() {} }) },
  apply: vi.fn(),
  play: vi.fn(async () => {}),
  stopSource: vi.fn(),
  levels: () => ({ output: { rms: -21 } }),
};
const create = vi.fn(async () => engine);
vi.mock("@/lib/studio/audio", () => ({ StudioAudio: { create } }));

const [clean, loud] = [defaultPatch("juniper"), defaultPatch("monarch")];

describe("hearing tones", () => {
  let lib: typeof import("@/lib/listen");
  beforeEach(async () => {
    vi.resetModules();
    vi.clearAllMocks();
    lib = await import("@/lib/listen");
  });
  const now = () => lib.useListening.getState();

  it("swaps the sound under the riff instead of starting it again", async () => {
    await lib.listen("a", clean);
    await lib.listen("b", loud);
    expect(now()).toEqual({ id: "b", state: "playing" });
    expect(engine.apply.mock.calls).toEqual([[clean], [loud]]);
    expect(engine.play).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("stops the tone that's playing, and only that one", async () => {
    await lib.listen("a", clean);
    lib.hush("b");
    expect(now().state).toBe("playing");
    await lib.listen("a", clean);
    expect(now()).toEqual({ id: null, state: "off" });
    expect(engine.stopSource).toHaveBeenCalledTimes(1);
  });

  it("stays quiet when it's stopped or replaced while the engine loads", async () => {
    const first = lib.listen("a", clean);
    lib.hush("a");
    await first;
    expect(engine.play).not.toHaveBeenCalled();
    await Promise.all([lib.listen("a", clean), lib.listen("b", loud)]);
    expect(now()).toEqual({ id: "b", state: "playing" });
    expect(engine.apply.mock.calls).toEqual([[loud]]);
    expect(engine.play).toHaveBeenCalledTimes(1);
  });

  it("says so when audio can't start, and tries again on the next press", async () => {
    create.mockRejectedValueOnce(new Error("no audio"));
    await lib.listen("a", clean);
    expect(now()).toEqual({ id: "a", state: "error" });
    await lib.listen("a", clean);
    expect(now()).toEqual({ id: "a", state: "playing" });
  });
});
