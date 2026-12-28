/** Bundled and loaded into a bare page by engine.spec.ts: the engine, and ways to measure what comes out of it. */
import { StudioAudio } from "@/lib/studio/audio";
import { demoRiff, soon } from "@/lib/studio/dsp";
import { measureLoudness } from "@/lib/studio/loudness";
import { AMP_MODELS, EFFECT_TYPES, FACTORY_PRESETS, defaultPatch, newEffect, withAmpModel, type StudioPatch } from "@/lib/studio/patch";

export { StudioAudio, defaultPatch, newEffect, withAmpModel };
export const SR = 48000;
export const sleep = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));
export const factory = Object.fromEntries(FACTORY_PRESETS.map((f) => [f.id, f.patch]));

export function buffer(ctx: BaseAudioContext, data: Float32Array<ArrayBuffer>) {
  const b = ctx.createBuffer(1, data.length, ctx.sampleRate);
  b.copyToChannel(data, 0);
  return b;
}

/** The engine inside an offline context, so what it renders is exact and repeatable. */
async function offline(seconds: number) {
  const ctx = new OfflineAudioContext(2, seconds * SR, SR);
  Object.assign(ctx, { resume: async () => {}, close: async () => {} });
  const Real = globalThis.AudioContext;
  globalThis.AudioContext = function () { return ctx; } as unknown as typeof AudioContext;
  const engine = await StudioAudio.create().finally(() => { globalThis.AudioContext = Real; });
  return { ctx, engine };
}

/** Loudness at the speakers of every factory sound playing the riff, `gain` times as hard. */
export async function levels(matching: boolean, gain = 1) {
  const riff = demoRiff(SR).map((v) => v * gain);
  const rows: { id: string; lufs: number; peakDb: number }[] = [];
  for (const [id, patch] of Object.entries(factory)) {
    const { ctx, engine } = await offline(8);
    engine.setMatching(matching);
    await engine.apply(patch, true);
    await engine.play(buffer(ctx, riff));
    const out = await ctx.startRendering();
    rows.push({ id, ...measureLoudness([out.getChannelData(0), out.getChannelData(1)], SR) });
  }
  return rows;
}

/** Every amp, pedal and factory sound, by name. */
export const sounds: Record<string, StudioPatch> = {
  ...factory,
  ...Object.fromEntries(AMP_MODELS.map((m) => [`default ${m}`, defaultPatch(m)])),
  ...Object.fromEntries(EFFECT_TYPES.filter((t) => t !== "gate").map((t) => [`fx ${t}`, { ...defaultPatch("lumen"), effects: [newEffect(t, "x")] }])),
  "cab off": { ...defaultPatch("prism"), cab: { ...defaultPatch().cab, on: false } },
};

function bands(x: Float32Array) {
  const N = 4096;
  const re = new Float64Array(N), im = new Float64Array(N), power = new Float64Array(N / 2);
  for (let s = SR; s + N <= x.length; s += N) {
    for (let i = 0; i < N; i++) { re[i] = x[s + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N)); im[i] = 0; }
    for (let i = 1, j = 0; i < N; i++) {
      let bit = N >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) [re[i], re[j]] = [re[j], re[i]];
    }
    for (let len = 2; len <= N; len <<= 1) for (let i = 0; i < N; i += len) for (let k = 0; k < len / 2; k++) {
      const c = Math.cos((-2 * Math.PI * k) / len), sn = Math.sin((-2 * Math.PI * k) / len), p = i + k, q = p + len / 2;
      const tr = re[q] * c - im[q] * sn, ti = re[q] * sn + im[q] * c;
      re[q] = re[p] - tr; im[q] = im[p] - ti; re[p] += tr; im[p] += ti;
    }
    for (let i = 0; i < N / 2; i++) power[i] += re[i] ** 2 + im[i] ** 2;
  }
  const out: number[] = [];
  for (let f = 60; f < 9000; f *= 1.26) {
    let e = 1e-9;
    for (let i = Math.floor((f * N) / SR); i < Math.ceil((f * 1.26 * N) / SR); i++) e += power[i];
    out.push(Math.round(100 * Math.log10(e)) / 10);
  }
  return out;
}

/** A sound's tone: how much comes out in each third of an octave, dB, before the limiter, at its saved level. */
export async function fingerprint(id: string) {
  const { ctx, engine } = await offline(5);
  const patch = sounds[id];
  engine.setMatching(false);
  engine["mute"].disconnect();
  engine["bus"].connect(ctx.destination);
  // Where a gate opens depends on what came just before; its own tests cover it.
  await engine.apply({ ...patch, gate: { ...patch.gate, on: false }, effects: patch.effects.filter((e) => e.type !== "gate") });
  await engine.play(buffer(ctx, demoRiff(SR).slice(0, SR * 5)));
  return bands((await ctx.startRendering()).getChannelData(0));
}

const db = (v: number) => 20 * Math.log10(Math.max(v, 1e-6));

/** What's left above 10 kHz. A guitar speaker lets nothing through up there, so it's a click. */
function above10k(x: Float32Array, rate: number) {
  let y = x;
  for (const q of [0.541, 1.306]) {
    const w = (2 * Math.PI * 10000) / rate, alpha = Math.sin(w) / (2 * q), c = Math.cos(w), a0 = 1 + alpha;
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    y = y.map((v) => { const o = (((1 + c) / 2) * (v - 2 * x1 + x2) + 2 * c * y1 - (1 - alpha) * y2) / a0; x2 = x1; x1 = v; y2 = y1; y1 = o; return o; });
  }
  return y;
}

/** Holds a low note, makes each change in turn, in real time, and reports the loudest click against the note's own top end, and the deepest hole, dB. */
export async function changes() {
  const engine = await StudioAudio.create(), { ctx } = engine, R = ctx.sampleRate;
  const code = `registerProcessor("tape", class extends AudioWorkletProcessor { process([i]) { this.port.postMessage([currentFrame, i[0]?.slice()]); return true; } })`;
  await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([code], { type: "text/javascript" })));
  const tape = new AudioWorkletNode(ctx, "tape"), heard = new Float32Array(R * 30);
  let from: number | null = null, at = 0;
  // Laid end to end, not by frame number: Chrome now and then gives two blocks the same one.
  tape.port.onmessage = ({ data: [frame, x] }) => { from ??= frame as number; if (x && at + 128 < heard.length) heard.set(x, at); at += 128; };
  engine["mute"].connect(tape);

  const note = Float32Array.from({ length: R }, (_, i) => { let v = 0; for (let h = 1; h <= 20; h++) v += (0.12 * Math.sin((2 * Math.PI * 100 * h * i) / R + h * h)) / h; return v; });
  const still = (p: StudioPatch): StudioPatch => ({ ...p, gate: { ...p.gate, on: false }, effects: p.effects.filter((e) => ["overdrive", "distortion", "fuzz", "eq"].includes(e.type)) });
  const clean = still(factory["lumen-glass"]), heavy = still(factory["foundry-djent"]), fuzzy = still(factory["basalt-fuzzwall"]);
  const amp = defaultPatch("halcyon"), drive = newEffect("overdrive", "d"), eq = newEffect("eq", "e");
  const swap = (p: StudioPatch) => () => engine.apply(p, true), edit = (p: StudioPatch) => () => engine.apply(p);
  const steps: [string, () => Promise<unknown>][] = [
    ["clean to heavy", swap(heavy)], ["heavy to clean", swap(clean)], ["clean to fuzz", swap(fuzzy)], ["fuzz to another amp", swap(amp)],
    ["gain 5 to 8", edit({ ...amp, amp: { ...amp.amp, gain: 8 } })], ["gain back", edit(amp)],
    ["pedal added", edit({ ...amp, effects: [drive] })], ["pedal bypassed", edit({ ...amp, effects: [{ ...drive, on: false }] })],
    ["pedal back on", edit({ ...amp, effects: [drive] })], ["EQ added", edit({ ...amp, effects: [drive, { ...eq, params: { ...eq.params, b1k: 8 } }] })],
    ["pedals removed", edit(amp)],
  ];
  await engine.apply(clean, true);
  await engine.play(buffer(ctx, note));
  await sleep(500);
  const marks: [string, number][] = [];
  for (const [name, go] of steps) {
    marks.push([name, Math.round(ctx.currentTime * R) - from!]);
    await go();
    await sleep(700);
  }
  await sleep(100);
  void engine.dispose();

  const high = above10k(heard, R), ms = (n: number) => Math.round((n * R) / 1000);
  const top = (a: number, b: number) => db(high.subarray(Math.max(0, a), b).reduce((m, v) => Math.max(m, Math.abs(v)), 0));
  const rms = (a: number, b: number) => db(Math.sqrt(heard.subarray(Math.max(0, a), b).reduce((s, v) => s + v * v, 0) / (b - a)));
  return marks.map(([name, at]) => {
    let hole = Infinity;
    for (let t = 0; t < 400; t += 5) hole = Math.min(hole, rms(at + ms(t), at + ms(t + 10)));
    return {
      name,
      click: top(at, at + ms(400)) - Math.max(top(at - ms(200), at - ms(10)), top(at + ms(500), at + ms(690)), -70),
      hole: hole - Math.min(rms(at - ms(200), at - ms(10)), rms(at + ms(500), at + ms(690))),
    };
  });
}

/** How long after a fade was due the audio thread hears of it, ms, at worst, with the page busy just before and while asking. Below zero is in time. */
export async function lateness() {
  const engine = await StudioAudio.create(), { ctx } = engine;
  const code = `registerProcessor("clock", class extends AudioWorkletProcessor { constructor() { super(); this.port.onmessage = ({ data }) => this.port.postMessage((currentFrame / sampleRate - data) * 1000); } process() { return true; } })`;
  await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([code], { type: "text/javascript" })));
  const clock = new AudioWorkletNode(ctx, "clock");
  engine["mute"].connect(clock);
  await engine.apply(defaultPatch("lumen"), true);
  await engine.play(buffer(ctx, new Float32Array(SR)));
  await sleep(600);
  const busy = (ms: number) => { for (const end = performance.now() + ms; performance.now() < end;); };
  const ask = () => new Promise<number>((ok) => { clock.port.onmessage = ({ data }) => ok(data); clock.port.postMessage(soon(ctx)); });
  const worst = { idle: -Infinity, before: -Infinity, during: -Infinity }, early = { idle: 0, before: 0, during: 0 };
  const note = (when: keyof typeof worst, late: number) => { worst[when] = Math.max(worst[when], late); early[when] = Math.min(early[when], late); };
  for (let i = 0; i < 40; i++) {
    await sleep(5 + Math.random() * 25);
    engine.levels();
    note("idle", await ask());
    await sleep(5 + Math.random() * 25);
    setTimeout(() => busy(25), 0);
    await sleep(1);
    note("before", await ask());
    await sleep(5 + Math.random() * 25);
    engine.levels();
    busy(25);
    note("during", await ask());
  }
  void engine.dispose();
  return { worst, early };
}

/** The engine with a pretend interface: whatever is connected to `mic` is what the browser hears. */
export async function withMic() {
  const engine = await StudioAudio.create(), { ctx } = engine;
  const mic = new MediaStreamAudioDestinationNode(ctx, { channelCount: 2 });
  const state = { delay: 0, track: null as MediaStreamTrack | null, troubles: [] as string[] };
  engine.ontrouble = (what) => { state.troubles.push(what); };
  MediaDevices.prototype.getUserMedia = async () => {
    await sleep(state.delay);
    const stream = mic.stream.clone();
    state.track = stream.getAudioTracks()[0];
    return stream;
  };
  const loop = (data: Float32Array<ArrayBuffer>) => { const s = ctx.createBufferSource(); s.buffer = buffer(ctx, data); s.loop = true; s.start(); return s; };
  /** The loudest the output gets in this long, dB. */
  const heard = async (ms: number) => { let top = -100; for (const end = performance.now() + ms; performance.now() < end; await sleep(25)) top = Math.max(top, engine.levels().output.rms); return top; };
  return { engine, ctx, mic, state, loop, heard };
}
