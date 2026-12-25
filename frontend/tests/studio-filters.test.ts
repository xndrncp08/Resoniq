import { describe, expect, it } from "vitest";
import { seriesDb } from "@/lib/eq";
import { ampFilters, cabFilters } from "@/lib/studio/dsp";
import { AMP_MODELS, defaultPatch } from "@/lib/studio/patch";

const at = (filters: Record<string, Parameters<typeof seriesDb>[0][number]>, hz: number) => seriesDb(Object.values(filters), [hz])[0];

describe("studio response curve", () => {
  it("matches the Web Audio spec at the points that are easy to check by hand", () => {
    // A lowpass or highpass with Q = q dB sits at exactly q dB on its corner.
    for (const type of ["lowpass", "highpass"] as const) expect(seriesDb([{ type, frequency: 1000, gain: 0, q: 0.707 }], [1000])[0]).toBeCloseTo(0.707, 6);
    expect(seriesDb([{ type: "peaking", frequency: 800, gain: 6, q: 0.9 }], [800])[0]).toBeCloseTo(6, 6);
    // Shelves reach their full gain well past the corner.
    expect(seriesDb([{ type: "lowshelf", frequency: 2000, gain: -9, q: 0.707 }], [20])[0]).toBeCloseTo(-9, 1);
    // Far below its corner a highpass falls 12 dB per octave.
    const [lo, hi] = seriesDb([{ type: "highpass", frequency: 2000, gain: 0, q: 0.707 }], [50, 100]);
    expect(hi - lo).toBeCloseTo(12.04, 1);
  });

  it("moves the way each control says it does, on every amp", () => {
    for (const model of AMP_MODELS) {
      const p = defaultPatch(model);
      const amp = (o: object) => ampFilters({ amp: { ...p.amp, ...o } });
      expect(at(amp({ bass: 9 }), 80)).toBeGreaterThan(at(amp({ bass: 1 }), 80) + 10);
      expect(at(amp({ treble: 9 }), 6000)).toBeGreaterThan(at(amp({ treble: 1 }), 6000) + 10);
      expect(at(amp({ tight: true }), 60)).toBeLessThan(at(amp({ tight: false }), 60));
      const presence = at(amp({ presence: 9 }), 9000) - at(amp({ presence: 1 }), 9000);
      // Bellwether's "Cut" works backwards.
      expect(Math.sign(presence)).toBe(model === "bellwether" ? -1 : 1);
    }
  });

  it("darkens toward the speaker's edge and goes flat when the cabinet is off", () => {
    const { cab } = defaultPatch();
    const c = (o: object) => cabFilters({ cab: { ...cab, ...o } });
    expect(at(c({ micPosition: 10 }), 5000)).toBeLessThan(at(c({ micPosition: 0 }), 5000) - 6);
    expect(Math.abs(at(c({ on: false }), 1000))).toBeLessThan(0.1);
  });
});
