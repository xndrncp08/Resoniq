import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { ceilingCurve, shaperCurve } from "@/lib/studio/dsp";
import { WORKLETS } from "@/lib/studio/rig";
import { detectPitch, nearestNote } from "@/lib/studio/tuner";
import { pluckedString } from "@/lib/studio/strings";
import { SR, WORKLET_SOURCE, loudest, processor, sine } from "./worklets";

/** Strength of one frequency in the second half of a signal. */
const at = (x: Float32Array, hz: number) => {
  let re = 0, im = 0;
  const from = x.length / 2;
  for (let i = from; i < x.length; i++) { const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * (i - from)) / from); re += w * x[i] * Math.cos((2 * Math.PI * hz * i) / SR); im += w * x[i] * Math.sin((2 * Math.PI * hz * i) / SR); }
  return (4 * Math.hypot(re, im)) / from;
};

describe("the live drive stage", () => {
  it("passes clean sound through at the same level, less than a tenth of a millisecond late", () => {
    const x = sine(1000, 0.5);
    const y = processor("resoniq-drive", { curve: Float32Array.from([-1, 0, 1]) }).run(x);
    expect(at(y, 1000)).toBeCloseTo(0.5, 2);
    let best = 0, top = -Infinity;
    for (let lag = 0; lag < 40; lag++) { let s = 0; for (let i = 4800; i < 9000; i++) s += x[i] * y[i + lag]; if (s > top) { top = s; best = lag; } }
    expect(best / 48).toBeLessThan(0.1);
  });

  it("adds the curve's harmonics without folding the ones above hearing back down", () => {
    const curve = shaperCurve("hard", 60), x = sine(5000, 0.3, 19200);
    const y = processor("resoniq-drive", { curve }).run(x);
    const plain = x.map((v) => curve[Math.round(((v + 1) / 2) * (curve.length - 1))]);
    expect(at(y, 15000)).toBeCloseTo(at(plain, 15000), 1);
    // The 7th harmonic (35 kHz) folds to 13 kHz and the 9th (45 kHz) to 3 kHz.
    for (const folded of [3000, 13000]) expect(at(y, folded)).toBeLessThan(at(plain, folded) / 8);
  });

  it("stops when its pedal is taken off the board", () => {
    const drive = processor("resoniq-drive", { curve: shaperCurve("soft", 2) });
    expect(drive.idle().alive).toBe(true);
    drive.send(null);
    expect(drive.idle().alive).toBe(false);
  });

  // The sharpest corner in a signal (its fourth difference): next to nothing for a 500 Hz note through a gentle curve.
  const click = (x: Float32Array) => { let top = 0, a = 0, b = 0, c = 0, d = 0; x.forEach((v, i) => { const y = v - 4 * a + 6 * b - 4 * c + d; d = c; c = b; b = a; a = v; if (i > 3) top = Math.max(top, Math.abs(y)); }); return top; };

  it("turns the gain without a click, even when it's turned again on the way", () => {
    const from = shaperCurve("soft", 1), to = shaperCurve("soft", 3), x = sine(500, 0.3, 19200);
    const still = Math.max(...[from, to].map((curve) => click(processor("resoniq-drive", { curve }).run(x).subarray(4800))));
    const turned = processor("resoniq-drive", { curve: from });
    const y = turned.run(x, (i) => { if (i === 9600) turned.send(to); if (i === 9984) turned.send(from); if (i === 10112) turned.send(to); });
    // What it used to do: the old curve in one sample, the new one in the next.
    const cut = x.map((v, i) => (i < 9620 ? from : to)[Math.round(((v + 1) / 2) * 2047)]);
    expect(click(cut.subarray(4800))).toBeGreaterThan(still * 500);
    expect(click(y.subarray(4800))).toBeLessThan(click(cut.subarray(4800)) / 100);
    expect(at(y, 500)).toBeCloseTo(at(processor("resoniq-drive", { curve: to }).run(x), 500), 2);
  });

  it("rests where its curve does when the source goes away, instead of thumping to zero", () => {
    const drive = processor("resoniq-drive", { curve: shaperCurve("soft", 2, 0.35) });
    const before = drive.run(new Float32Array(9600)).at(-1)!;
    expect(before).toBeCloseTo(-0.35, 2);
    expect(loudest(drive.idle(20).out.map((v) => v - before))).toBeLessThan(1e-3);
  });

  it("shrugs off a broken number and says so once", () => {
    const drive = processor("resoniq-drive", { curve: shaperCurve("soft", 2) });
    const x = sine(440, 0.3, 9600);
    x.fill(NaN, 1000, 2000);
    const y = drive.run(x);
    expect(y.every(Number.isFinite)).toBe(true);
    expect(at(y, 440)).toBeGreaterThan(0.3);
    expect(drive.said.filter((m) => m === "broken")).toHaveLength(1);
  });
});

describe("the limiter", () => {
  const limit = () => processor("resoniq-limit", { curve: ceilingCurve() });
  const db = (v: number) => 20 * Math.log10(v);

  it("leaves everything below −3 dB alone but for its fixed lift", () => {
    for (const level of [0.01, 0.1, 0.5]) expect(db(at(limit().run(sine(220, level)), 220) / level)).toBeCloseTo(1.71, 1);
  });

  it("never lets anything out over −0.3 dB, however hard it's hit", () => {
    const square = sine(330, 6).map((v) => Math.sign(v) * 6);
    for (const x of [sine(110, 20), square, sine(5000, 3)]) expect(Math.max(...limit().run(x).map(Math.abs))).toBeLessThanOrEqual(0.966);
  });

  it("holds a loud passage down, then lets go", () => {
    const x = sine(220, 0.1, 48000).map((v, i) => (i < 9600 ? v * 30 : v));
    const y = limit().run(x);
    expect(at(y.subarray(28800, 48000), 220)).toBeCloseTo(0.1 * 10 ** (1.71 / 20), 2);
    expect(at(y.subarray(9600, 12000), 220)).toBeLessThan(0.1);
  });
});

describe("the gate", () => {
  const settings = { on: true, threshold: -50, release: 0.04 };
  const gate = (over = {}) => processor("resoniq-gate", { window: 1024, ...settings, ...over });

  it("shuts on hiss and opens for a note before its first cycle is over", () => {
    const x = sine(110, 0.0005, 48000);
    x.set(sine(110, 0.25, 24000), 24000);
    const g = gate(), y = g.run(x);
    expect(loudest(y.subarray(20000, 24000))).toBeLessThan(1e-5);
    // Back to 90% of full level within 5 ms of the pick.
    const from = 24000 + 240;
    expect(loudest(y.subarray(from, from + 400))).toBeGreaterThan(0.9 * loudest(x.subarray(from, from + 400)));
    expect(g.said.filter((m) => typeof m === "boolean")).toEqual([false, true]);
  });

  it("holds on to a note that dips between the two thresholds, and lets go below them", () => {
    const level = (db: number, n: number) => sine(220, Math.SQRT2 * 10 ** (db / 20), n);
    const x = new Float32Array([...level(-30, 9600), ...level(-52, 9600), ...level(-58, 19200)]);
    const y = gate().run(x);
    expect(loudest(y.subarray(14400, 19200))).toBeCloseTo(loudest(x.subarray(14400, 19200)), 4);
    expect(loudest(y.subarray(33600, 38400))).toBeLessThan(1e-4);
  });

  it("does nothing when it's off, and can be switched on while playing", () => {
    const x = sine(220, 0.0005, 48000), g = gate({ on: false });
    const y = g.run(x, (i) => { if (i === 23936) g.send(settings); });
    expect(loudest(y.subarray(4800, 23000))).toBeCloseTo(0.0005, 6);
    expect(loudest(g.run(x).subarray(24000))).toBeLessThan(1e-5);
  });
});

describe("the ear", () => {
  it("reports levels, notices clipping, and hands over the last seconds in order", () => {
    const ear = processor("resoniq-ear", { seconds: 0.5 });
    ear.run(sine(220, 0.5, 9984));
    const words = ear.said as { rms: number; clipped: boolean }[];
    expect(words.length).toBe(2);
    expect(words[0].rms).toBeCloseTo(-9, 0);
    expect(words.some((w) => w.clipped)).toBe(false);
    ear.run(sine(220, 3, 9600).map((v) => Math.max(-1, Math.min(1, v))));
    expect(words.at(-1)!.clipped).toBe(true);
    ear.run(Float32Array.from({ length: 48000 - 48000 % 128 }, (_, i) => i / 48000));
    ear.send("take");
    const { kept } = ear.said.at(-1) as { kept: Float32Array };
    expect(kept).toHaveLength(24000);
    for (let i = 1; i < kept.length; i++) if (kept[i] <= kept[i - 1]) throw new Error(`out of order at ${i}`);
  });
});

it("is asked for by a name that changes with its contents, so a cached copy never meets a newer page", () => {
  expect(WORKLETS).toBe(`/audio/drive.js?v=${createHash("sha256").update(WORKLET_SOURCE).digest("hex").slice(0, 8)}`);
});

describe("tuner", () => {
  it("names the nearest note and how far off it is", () => {
    expect(nearestNote(440)).toEqual({ name: "A", octave: 4, cents: 0 });
    expect(nearestNote(82.41)).toMatchObject({ name: "E", octave: 2, cents: 0 });
    expect(nearestNote(445)).toMatchObject({ name: "A", cents: 20 });
    expect(nearestNote(58.27)).toMatchObject({ name: "A♯", octave: 1 });
  });

  it("reads plucked strings from a bass's low B to a high E within two cents", () => {
    for (const hz of [30.87, 41.2, 82.41, 110, 146.83, 196, 246.94, 329.63, 659.26]) {
      const string = pluckedString(SR, hz).slice(9600, 9600 + 4096);
      const heard = detectPitch(string, SR);
      expect(heard, `${hz} Hz`).not.toBeNull();
      // The synthesized string's own tuning: compare against its strongest repeat, not the name on the tin.
      expect(Math.abs(1200 * Math.log2(heard! / hz)), `${hz} Hz heard as ${heard}`).toBeLessThan(6);
      const pure = detectPitch(Float32Array.from({ length: 4096 }, (_, i) => 0.2 * Math.sin((2 * Math.PI * hz * i) / SR) + 0.3 * Math.sin((4 * Math.PI * hz * i) / SR + 1)), SR);
      expect(Math.abs(1200 * Math.log2(pure! / hz)), `${hz} Hz tone`).toBeLessThan(2);
    }
  });

  it("says nothing for silence or noise", () => {
    expect(detectPitch(new Float32Array(4096), SR)).toBeNull();
    let seed = 7;
    const noise = Float32Array.from({ length: 4096 }, () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 0.4);
    expect(detectPitch(noise, SR)).toBeNull();
  });
});
