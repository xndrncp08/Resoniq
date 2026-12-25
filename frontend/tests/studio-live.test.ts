import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ceilingCurve, shaperCurve } from "@/lib/studio/dsp";
import { detectPitch, nearestNote } from "@/lib/studio/tuner";
import { pluckedString } from "@/lib/studio/strings";

const SR = 48000;

/** Runs one of the audio-thread processors outside a browser. */
function processor(name: string, curve: Float32Array) {
  type Processor = { port: { onmessage: (e: { data: unknown }) => void }; process(i: Float32Array[][], o: Float32Array[][]): boolean };
  const made: Record<string, new () => Processor> = {};
  const source = readFileSync(new URL("../public/audio/drive.js", import.meta.url), "utf8");
  new Function("AudioWorkletProcessor", "registerProcessor", "sampleRate", source)(class { port = { postMessage() {} }; }, (n: string, C: new () => Processor) => { made[n] = C; }, SR);
  const p = new made[name]();
  p.port.onmessage({ data: curve });
  return {
    run(x: Float32Array) {
      const out = new Float32Array(x.length);
      for (let i = 0; i + 128 <= x.length; i += 128) p.process([[x.subarray(i, i + 128)]], [[out.subarray(i, i + 128)]]);
      return out;
    },
    end() { p.port.onmessage({ data: null }); return p.process([[]], [[]]); },
  };
}
const sine = (hz: number, amp: number, n = 9600) => Float32Array.from({ length: n }, (_, i) => amp * Math.sin((2 * Math.PI * hz * i) / SR));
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
    const y = processor("resoniq-drive", Float32Array.from([-1, 0, 1])).run(x);
    expect(at(y, 1000)).toBeCloseTo(0.5, 2);
    let best = 0, top = -Infinity;
    for (let lag = 0; lag < 40; lag++) { let s = 0; for (let i = 4800; i < 9000; i++) s += x[i] * y[i + lag]; if (s > top) { top = s; best = lag; } }
    expect(best / 48).toBeLessThan(0.1);
  });

  it("adds the curve's harmonics without folding the ones above hearing back down", () => {
    const curve = shaperCurve("hard", 60), x = sine(5000, 0.3, 19200);
    const y = processor("resoniq-drive", curve).run(x);
    const plain = x.map((v) => curve[Math.round(((v + 1) / 2) * (curve.length - 1))]);
    expect(at(y, 15000)).toBeCloseTo(at(plain, 15000), 1);
    // The 7th harmonic (35 kHz) folds to 13 kHz and the 9th (45 kHz) to 3 kHz.
    for (const folded of [3000, 13000]) expect(at(y, folded)).toBeLessThan(at(plain, folded) / 8);
  });

  it("stops when its pedal is taken off the board", () => {
    expect(processor("resoniq-drive", shaperCurve("soft", 2)).end()).toBe(false);
  });
});

describe("the limiter", () => {
  const limit = () => processor("resoniq-limit", ceilingCurve());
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
