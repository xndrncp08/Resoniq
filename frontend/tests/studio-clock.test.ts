import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { soon } from "@/lib/studio/dsp";

/** An audio clock that, like Firefox's, only moves on when the page gets a moment. */
const context = (currentTime = 5, state = "running") => ({ currentTime, state }) as unknown as BaseAudioContext & { currentTime: number; state: string };

describe("when a fade begins", () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ["performance"] }); });
  afterEach(() => { vi.useRealTimers(); });

  it("is a moment from now, not from when the page last looked up", () => {
    const ctx = context();
    expect(soon(ctx)).toBeCloseTo(5.01, 6);
    vi.advanceTimersByTime(30); // Busy: the clock it can read hasn't moved.
    expect(soon(ctx)).toBeCloseTo(5.04, 6);
    ctx.currentTime = 5.03;
    expect(soon(ctx)).toBeCloseTo(5.04, 6);
  });

  it("doesn't wait out a pause, a dropout or a clock that runs slow", () => {
    const ctx = context();
    soon(ctx);
    ctx.state = "suspended";
    vi.advanceTimersByTime(60_000);
    expect(soon(ctx)).toBeCloseTo(5.01, 6);
    ctx.state = "running";
    expect(soon(ctx)).toBeCloseTo(5.01, 6);
    vi.advanceTimersByTime(700); // The sound stopped for this long.
    expect(soon(ctx)).toBeCloseTo(5.11, 6);
    for (let i = 0; i < 6; i++) { vi.advanceTimersByTime(1000); ctx.currentTime += 0.999; soon(ctx); }
    expect(soon(ctx) - ctx.currentTime).toBeLessThan(0.02);
  });

  it("is exact in an offline render", () => {
    expect(soon(context(0, "suspended"))).toBe(0.01);
  });
});
