import { describe, expect, it } from "vitest";
import { CHORD_NAMES, MODES, StringMotion, pluckedString, pullShape, stringHz } from "@/lib/studio/strings";

const at = (shape: Float32Array, s: number) => shape.reduce((sum, a, i) => sum + a * Math.sin((i + 1) * Math.PI * s), 0);

/** Pitch of a note by autocorrelation around the expected period, with parabolic interpolation. */
function pitch(x: Float32Array, rate: number, expected: number) {
  const from = Math.round(rate * 0.2), n = 8192;
  const r = (lag: number) => { let s = 0; for (let i = 0; i < n; i++) s += x[from + i] * x[from + i + lag]; return s; };
  const guess = Math.round(rate / expected);
  let best = guess;
  for (let l = guess - 4; l <= guess + 4; l++) if (r(l) > r(best)) best = l;
  const [a, b, c] = [r(best - 1), r(best), r(best + 1)];
  return rate / (best + (a - c) / (2 * (a - 2 * b + c)));
}

describe("plucked strings", () => {
  it("sounds every chord note within 5 cents, at the same peak, and rings out", () => {
    for (const rate of [44100, 48000]) {
      for (const chord of CHORD_NAMES) {
        for (let i = 0; i < 6; i++) {
          const hz = stringHz(chord, i);
          const x = pluckedString(rate, hz);
          expect(Math.abs(1200 * Math.log2(pitch(x, rate, hz) / hz)), `${chord} ${i} at ${rate}`).toBeLessThan(5);
          expect(Math.max(...x.subarray(0, rate).map(Math.abs))).toBeCloseTo(0.25, 2);
          expect(Math.abs(x[x.length - 1])).toBeLessThan(1e-3);
        }
      }
    }
  });

  it("bends to where it's held and is fixed at both ends", () => {
    const shape = new Float32Array(MODES);
    pullShape(0.3, 1, shape);
    expect(at(shape, 0)).toBeCloseTo(0);
    expect(at(shape, 1)).toBeCloseTo(0);
    expect(at(shape, 0.3)).toBeGreaterThan(0.85);
    expect(at(shape, 0.3)).toBeGreaterThan(at(shape, 0.6));
  });

  it("lets go without a jump, then settles", () => {
    const s = new StringMotion(6, 2);
    s.hold(0.4, 1);
    s.update(0.016);
    const before = at(s.shape, 0.4);
    s.release();
    expect(at(s.shape, 0.4)).toBeCloseTo(before, 5);
    expect(s.update(0.016)).toBe(true);
    for (let i = 0; i < 1000; i++) s.update(0.016);
    expect(s.update(0.016)).toBe(false);
    expect(Math.abs(at(s.shape, 0.4))).toBeLessThan(1e-4);
  });
});
