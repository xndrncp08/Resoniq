import { describe, expect, it } from "vitest";
import { demoRiff } from "@/lib/studio/dsp";
import { inputProblem, steady } from "@/lib/studio/input";
import { excerpt, measureLoudness } from "@/lib/studio/loudness";
import { pluckedString } from "@/lib/studio/strings";
import { sine } from "./worklets";

const at = (hz: number, amp: number, seconds: number, rate: number) => Float32Array.from({ length: Math.round(seconds * rate) }, (_, i) => amp * Math.sin((2 * Math.PI * hz * i) / rate));

describe("loudness, against the figures in ITU-R BS.1770 and EBU Tech 3341", () => {
  it("reads a full-scale 997 Hz sine in one channel as −3.01 LUFS, at any sample rate", () => {
    for (const rate of [44100, 48000, 96000]) expect(measureLoudness([at(997, 1, 3, rate), new Float32Array(3 * rate)], rate).lufs).toBeCloseTo(-3.01, 1);
  });

  it("reads a stereo 1 kHz sine at −23 dBFS as −23 LUFS", () => {
    const x = at(1000, 10 ** (-23 / 20), 5, 48000);
    const { lufs, peakDb } = measureLoudness([x, x], 48000);
    expect(lufs).toBeCloseTo(-23, 1);
    expect(peakDb).toBeCloseTo(-23, 1);
  });

  it("isn't fooled by the quiet before and after", () => {
    const quiet = at(1000, 10 ** (-36 / 20), 10, 48000), loud = at(1000, 10 ** (-23 / 20), 30, 48000);
    const x = new Float32Array([...quiet, ...loud, ...quiet]);
    expect(measureLoudness([x, x], 48000).lufs).toBeCloseTo(-23, 1);
  });

  it("hears bass as quieter than it measures, and silence as nothing", () => {
    const [bass, mid] = [40, 1000].map((hz) => measureLoudness([at(hz, 0.1, 2, 48000)], 48000).lufs);
    expect(bass).toBeLessThan(mid - 4);
    expect(measureLoudness([new Float32Array(48000)], 48000).lufs).toBe(-Infinity);
  });
});

describe("an excerpt that stands for the whole", () => {
  it("is as loud as the recording it's from", () => {
    const riff = demoRiff(48000), short = excerpt(riff, 48000)!;
    expect(short).toHaveLength(4 * 48000);
    expect(Math.abs(measureLoudness([short], 48000).lufs - measureLoudness([riff], 48000).lufs)).toBeLessThan(0.7);
  });

  it("skips the silence around the playing", () => {
    const x = new Float32Array(60 * 48000);
    x.set(sine(220, 0.3, 5 * 48000), 41 * 48000);
    expect(measureLoudness([excerpt(x, 48000)!], 48000).lufs).toBeCloseTo(measureLoudness([sine(220, 0.3, 48000)], 48000).lufs, 1);
  });

  it("has nothing to say about silence, hiss or a single note", () => {
    expect(excerpt(new Float32Array(48000 * 5), 48000)).toBeNull();
    expect(excerpt(sine(220, 0.0008, 48000 * 5), 48000)).toBeNull();
    expect(excerpt(sine(220, 0.3, 48000), 48000)).toBeNull();
  });
});

describe("live input", () => {
  /** Levels as the audio thread reports them, ten a second. */
  const levels = (x: Float32Array) => Array.from({ length: Math.floor(x.length / 4800) }, (_, i) => { let s = 0; for (const v of x.subarray(i * 4800, i * 4800 + 4800)) s += v * v; return 10 * Math.log10(s / 4800 + 1e-10); });
  const everSteady = (l: number[]) => l.some((_, i) => steady(l.slice(0, i + 1)));

  it("suspects a level that holds still for seconds, not strings, riffs or silence", () => {
    expect(everSteady(levels(sine(700, 0.2, 48000 * 4)))).toBe(true);
    expect(everSteady(levels(demoRiff(48000)))).toBe(false);
    for (const hz of [82.41, 110, 196, 329.63]) expect(everSteady(levels(pluckedString(48000, hz, 8)))).toBe(false);
    expect(everSteady(levels(new Float32Array(48000 * 5)))).toBe(false);
  });

  it("says what went wrong and what to do", () => {
    const named = (name: string) => inputProblem(Object.assign(new Error(), { name }));
    expect(named("NotAllowedError")).toMatch(/isn't allowed/);
    expect(named("NotReadableError")).toMatch(/busy/);
    expect(named("OverconstrainedError")).toMatch(/isn't connected any more/);
    expect(named("SyntaxError")).toBeNull();
  });
});
