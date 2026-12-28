import { ceilingCurve, demoRiff, levelDb, soon } from "@/lib/studio/dsp";
import { RAW_INPUT, canHurry, steady } from "@/lib/studio/input";
import { excerpt, measureLoudness } from "@/lib/studio/loudness";
import type { StudioPatch } from "@/lib/studio/patch";
import { FADE, Rig, WORKLETS } from "@/lib/studio/rig";
import { detectPitch } from "@/lib/studio/tuner";

/**
 * The studio's audio engine: what's playing, through which rig, how loud.
 *
 *   source → rig (lib/studio/rig.ts) → limiter → ceiling (never above
 *   −0.3 dBFS) → speakers
 *
 * Changing to another sound never cuts the one you're hearing. The next rig is
 * built beside it and fed the same playing; once it has settled the two cross
 * over, and the old one's echoes ring out.
 *
 * Sounds are saved at whatever level they were made at, up to 20 dB apart. So
 * the engine first runs a few seconds of what's being played through the next
 * rig, faster than real time, measures how loud it comes out (LUFS) and sets
 * one fixed gain after it. The patch isn't changed, nor are its dynamics, and
 * turning a knob is always as loud as the knob makes it.
 */

/** Where matched sounds sit, LUFS at the speakers: about as loud as streamed music, with room above for a clean guitar's peaks. */
export const MATCHED_LUFS = -16;
/** The limiter's fixed lift, dB (public/audio/drive.js). */
const LIFT = 1.71;
/** The highest peak matching will send the limiter: it may shave the tallest pick attacks, no more. */
const PEAK_DB = 0;

/** `held` is how far the limiter is pulling the output down right now, dB (0 or less). `clipped`: the interface has just run out of range. */
export type Levels = { input: { rms: number; peak: number }; output: { rms: number; peak: number }; gateOpen: boolean; held: number; clipped: boolean };

/** Things that spoil or stop the sound without anyone pressing Stop. `dropouts`: this computer can't keep up with the smallest buffer. */
export type Trouble = "unplugged" | "feedback" | "paused" | "stalled" | "dropouts";

/** What loudness is judged on: a few seconds of playing, at `rate`. */
type Excerpt = { id: string; data: Float32Array<ArrayBuffer>; rate: number };
/** `aim` is the loudness going into the limiter, LUFS. */
type Reference = Excerpt & { of: AudioBuffer | MediaStream; aim: number; at: number };
type Impulse = { id: number; buffer: AudioBuffer };

type Source = { gain: GainNode; stop: () => void; stream?: MediaStream; sides?: GainNode[] };

const wait = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

let ids = 0;
/** The demo riff and the part of it sounds are judged by, for each sample rate. */
const riffs = new Map<number, { all: Float32Array<ArrayBuffer>; part: Excerpt }>();
function riffAt(rate: number) {
  let r = riffs.get(rate);
  if (!r) {
    const all = demoRiff(rate);
    riffs.set(rate, (r = { all, part: { id: "riff", data: excerpt(all, rate)!, rate } }));
  }
  return r;
}

/** Loudness already worked out, by what was played through what. It outlives an engine: a sound is as loud the next time. */
const measured = new Map<string, Promise<{ lufs: number; peakDb: number }>>();

/** How loud an excerpt comes out of a rig with this patch, worked out faster than real time. */
function measure(patch: StudioPatch, { id, data, rate }: Excerpt, ir: Impulse | null) {
  const key = `${id}:${ir?.id ?? ""}:${JSON.stringify({ ...patch, device: undefined })}`;
  let result = measured.get(key);
  if (!result) {
    result = (async () => {
      const ctx = new OfflineAudioContext(2, data.length, rate);
      await ctx.audioWorklet.addModule(WORKLETS);
      const rig = new Rig(ctx, patch, ir?.buffer ?? null);
      rig.output.gain.value = 1;
      const src = ctx.createBufferSource(), sound = ctx.createBuffer(1, data.length, rate);
      // Filled before it's handed over: Firefox plays what was in it at that moment.
      sound.copyToChannel(data, 0);
      src.buffer = sound;
      src.connect(rig.input);
      rig.output.connect(ctx.destination);
      src.start();
      const out = await ctx.startRendering();
      rig.dispose();
      return measureLoudness([out.getChannelData(0), out.getChannelData(1)], rate);
    })();
    result.catch(() => measured.delete(key));
    measured.set(key, result);
    if (measured.size > 60) measured.delete(measured.keys().next().value!);
  }
  return result;
}

/** Gets ready to play a sound before anyone presses Play, so it answers at once: no audio device is opened. */
export const warm = (patch: StudioPatch) => measure(patch, riffAt(48000).part, null).then(() => {});

/** Makes a decoded file safe to loop through filters: no broken numbers, no step at the seam. */
export function tidy(buffer: AudioBuffer): AudioBuffer {
  const fade = Math.min(Math.round(buffer.sampleRate * 0.004), buffer.length >> 1);
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    const x = buffer.getChannelData(ch);
    for (let i = 0; i < x.length; i++) if (!Number.isFinite(x[i])) x[i] = 0;
    for (let i = 0; i < fade; i++) { x[i] *= i / fade; x[x.length - 1 - i] *= i / fade; }
  }
  return buffer;
}

function mono(buffer: AudioBuffer) {
  if (buffer.numberOfChannels === 1) return buffer.getChannelData(0);
  const [l, r] = [buffer.getChannelData(0), buffer.getChannelData(1)];
  return l.map((v, i) => (v + r[i]) / 2);
}

export class StudioAudio {
  /** Called when something other than Stop ends the sound. */
  ontrouble: ((what: Trouble) => void) | null = null;

  // Everything that's played meets here, before the rig's own input level.
  private raw: GainNode;
  private tap: AnalyserNode;
  private ear: AudioWorkletNode;
  // The rigs' outputs meet here.
  private bus: GainNode;
  private mute: GainNode;
  private outputTap: AnalyserNode;
  private spectrumTap: AnalyserNode;
  private held = 0;

  private rig: Rig | null = null;
  private leaving: Rig[] = [];
  private ir: Impulse | null = null;
  /** The gain that matches the rig that's playing, dB. */
  private trim = 0;
  private matching = true;
  /** The gain each patch was last heard at, so undo goes back to exactly that. */
  private heardAt = new WeakMap<StudioPatch, number>();
  private reference: Reference;
  private wanted: { patch: StudioPatch; swap: boolean } | null = null;
  private changing: Promise<void> | null = null;
  private patch: StudioPatch | null = null;

  private riff: AudioBuffer;
  private source: Source | null = null;
  /** Goes up whenever the source changes, so a slow start (a permission prompt) can tell it's been overtaken. */
  private attempt = 0;
  /** Which of the interface's inputs is used; null is all of them. */
  private side: number | null = null;
  private notes = new Map<number, { src: AudioBufferSourceNode; gain: GainNode }>();
  private resting: ReturnType<typeof setTimeout> | undefined;
  private watch: ReturnType<typeof setInterval>;
  private recent: number[] = [];
  private lastWord = 0;
  private clippedAt = -Infinity;
  private kept: ((x: Float32Array) => void) | null = null;
  private closed = false;
  private block = new Float32Array(4096);

  /** `quick` asks for the shortest delay there is, for playing live. If the computer can't keep up, `ontrouble` hears of dropouts. */
  static async create(quick = false): Promise<StudioAudio> {
    quick &&= canHurry();
    const ctx = new AudioContext({ latencyHint: quick ? 0 : "interactive" });
    // Straight away, while the browser still counts this as part of the press that started it.
    void ctx.resume();
    try {
      await ctx.audioWorklet.addModule(WORKLETS);
      return new StudioAudio(ctx, quick);
    } catch (err) {
      void ctx.close();
      throw err;
    }
  }

  private constructor(readonly ctx: AudioContext, quick: boolean) {
    const riff = riffAt(ctx.sampleRate);
    this.riff = ctx.createBuffer(1, riff.all.length, ctx.sampleRate);
    this.riff.copyToChannel(riff.all, 0);
    this.reference = this.judgeBy(this.riff);

    this.raw = ctx.createGain();
    this.tap = ctx.createAnalyser();
    this.tap.fftSize = 4096;
    this.ear = new AudioWorkletNode(ctx, "resoniq-ear", { processorOptions: { seconds: 12 } });
    this.ear.port.onmessage = ({ data }) => {
      if (data.kept) return this.kept?.(data.kept);
      this.lastWord = performance.now();
      if (data.clipped) this.clippedAt = this.lastWord;
      if (this.source?.stream) this.checkFeedback(data.rms);
    };
    this.raw.connect(this.tap);
    this.raw.connect(this.ear);

    // Last line of defence for ears and speakers: a fast limiter just under full scale, then a ceiling nothing gets past.
    this.bus = ctx.createGain();
    const limit = new AudioWorkletNode(ctx, "resoniq-limit", { processorOptions: { curve: ceilingCurve() } });
    limit.port.onmessage = ({ data }) => {
      if (typeof data === "number") this.held = data;
    };
    this.mute = ctx.createGain();
    this.outputTap = ctx.createAnalyser();
    this.outputTap.fftSize = 1024;
    this.spectrumTap = ctx.createAnalyser();
    this.spectrumTap.fftSize = 4096;
    this.spectrumTap.smoothingTimeConstant = 0.78;
    this.bus.connect(limit).connect(this.mute).connect(this.outputTap).connect(ctx.destination);
    this.mute.connect(this.spectrumTap);
    this.ear.onprocessorerror = limit.onprocessorerror = () => this.ontrouble?.("stalled");
    ctx.onstatechange = () => void this.revive();
    document.addEventListener("visibilitychange", this.revive);
    // The audio thread says something ten times a second. Silence from it means the sound has stopped, whatever the browser reports.
    this.watch = setInterval(() => {
      if (this.source && ctx.state === "running" && !document.hidden && performance.now() - this.lastWord > 3000) this.ontrouble?.("stalled");
      if (quick) this.checkDropouts();
      soon(ctx);
    }, 1000);
  }

  // ── The sound ────────────────────────────────────────────────────────

  /**
   * Makes the rig sound like a patch. `swap` says it's another sound rather
   * than an edit to this one, so it comes in as loud as the last. Resolves
   * when you can hear it.
   */
  apply(patch: StudioPatch, swap = false): Promise<void> {
    this.patch = patch;
    if (!this.changing && !swap && this.rig?.fits(patch)) {
      this.rig.set(patch);
      this.heardAt.set(patch, this.trim);
      return Promise.resolve();
    }
    this.wanted = { patch, swap: swap || !!this.wanted?.swap };
    return (this.changing ??= this.change().finally(() => { this.changing = null; }));
  }

  private async change() {
    while (this.wanted && !this.closed) {
      const { swap } = this.wanted;
      let { patch } = this.wanted;
      this.wanted = null;
      if (this.rig?.fits(patch) && !swap) {
        this.rig.set(patch);
        this.heardAt.set(patch, this.trim);
        continue;
      }
      const trim = swap || !this.rig ? await this.match(patch) : (this.heardAt.get(patch) ?? this.trim);
      // More happened while that was measured: skip a sound that's already been passed over, but let edits to this one join in.
      const next = this.wanted as { patch: StudioPatch; swap: boolean } | null;
      if (next?.swap) continue;
      if (next) { patch = next.patch; this.wanted = null; }
      if (this.closed) return;
      await this.bring(patch, trim);
    }
  }

  /** Builds a rig, lets it settle on the live input, then crosses over to it. */
  private async bring(patch: StudioPatch, trim: number) {
    const rig = new Rig(this.ctx, patch, this.ir?.buffer ?? null);
    rig.onbroken = () => { if (rig === this.rig) this.mend(); };
    for (const n of rig.worklets) n.onprocessorerror = () => this.ontrouble?.("stalled");
    this.raw.connect(rig.input);
    rig.output.connect(this.bus);
    const old = this.rig;
    if (old && this.ctx.state === "running") {
      await Promise.race([rig.ready, wait(400)]);
      await wait(40);
      if (this.closed) return rig.dispose();
      old.leave();
      this.leaving.push(old);
      // Stepping through presets quickly shouldn't pile up tails.
      if (this.leaving.length > 2) this.leaving.shift()!.hush();
    } else old?.dispose();
    rig.enter(trim);
    this.rig = rig;
    this.trim = trim;
    this.heardAt.set(patch, trim);
    if (old) await wait(FADE * 5000);
  }

  /** Something in the rig stopped making sense for good (it can happen to a filter): a new one, at once. */
  private mend() {
    const old = this.rig;
    if (!old || !this.patch || this.changing) return;
    for (const r of [old, ...this.leaving.splice(0)]) r.dispose();
    this.rig = null;
    void this.bring(this.patch, this.trim);
  }

  // ── Loudness ─────────────────────────────────────────────────────────

  /** Turns loudness matching on or off; off plays every sound at the level it was saved at. */
  setMatching(on: boolean) {
    this.matching = on;
    if (!this.patch || !this.rig) return;
    if (on) return void this.apply(this.patch, true);
    this.trim = 0;
    this.rig.enter(0, 0.08);
    this.heardAt = new WeakMap([[this.patch, 0]]);
  }

  /** What matching is adding or taking off, dB. */
  get matchDb() {
    return this.trim;
  }

  /** The gain that brings a patch to the loudness it should be heard at, dB. */
  private async match(patch: StudioPatch): Promise<number> {
    if (!this.matching) return 0;
    try {
      await this.listenBack();
      const { lufs, peakDb } = await measure(patch, this.reference, this.ir);
      // Nothing gets through it (a gate shut on this playing): leave the level alone.
      if (!Number.isFinite(lufs)) return this.trim;
      return clamp(Math.min(this.reference.aim - lufs, PEAK_DB - peakDb), -48, 18);
    } catch {
      return this.trim;
    }
  }

  /** The part of a recording to judge loudness by, or of the demo riff if there's not enough playing in it. */
  private judgeBy(of: AudioBuffer): Reference {
    const data = of === this.riff ? null : excerpt(mono(of), of.sampleRate);
    return { ...(data ? { id: `file ${++ids}`, data, rate: of.sampleRate } : riffAt(this.ctx.sampleRate).part), of, aim: MATCHED_LUFS - LIFT, at: 0 };
  }

  /**
   * Playing live, sounds are compared on your own guitar: how hard you play
   * decides how much louder a dirty amp is than a clean one. The next sound
   * then comes in as loud as this one is now, within reason.
   */
  private async listenBack() {
    const stream = this.source?.stream;
    if (!stream || !this.rig) return;
    if (this.reference.of === stream && performance.now() - this.reference.at < 20_000) return;
    const kept = await Promise.race([new Promise<Float32Array>((ok) => { this.kept = ok; this.ear.port.postMessage("take"); }), wait(300)]);
    const data = kept && excerpt(kept, this.ctx.sampleRate);
    if (!data) return;
    this.reference = { ...this.reference, id: `live ${++ids}`, of: stream, data, rate: this.ctx.sampleRate, at: performance.now() };
    const now = (await measure(this.rig.patch, this.reference, this.ir)).lufs + this.trim;
    if (Number.isFinite(now)) this.reference.aim = clamp(now, -32 - LIFT, MATCHED_LUFS + 3 - LIFT);
  }

  /**
   * A cabinet impulse response (a WAV of a real or imagined speaker and mic)
   * replaces the filter cabinet while the cabinet is on; null goes back to
   * the filters. Normalized to unit energy, then matched like any new sound.
   */
  setImpulse(ir: AudioBuffer | null) {
    this.ir = null;
    if (ir) {
      let energy = 0;
      for (let ch = 0; ch < ir.numberOfChannels; ch++) for (const v of ir.getChannelData(ch)) energy += v * v;
      const scale = 1 / Math.sqrt(energy / ir.numberOfChannels || 1);
      const buffer = this.ctx.createBuffer(ir.numberOfChannels, ir.length, ir.sampleRate);
      for (let ch = 0; ch < ir.numberOfChannels; ch++) buffer.copyToChannel(ir.getChannelData(ch).map((v) => v * scale), ch);
      this.ir = { id: ++ids, buffer };
    }
    return this.patch ? this.apply(this.patch, true) : Promise.resolve();
  }

  // ── What's playing ───────────────────────────────────────────────────

  /** Loops a recording through the rig, or the demo riff. False if something else was started or stopped meanwhile. */
  async play(buffer: AudioBuffer = this.riff): Promise<boolean> {
    const turn = this.begin();
    if (this.reference.of !== buffer) {
      this.reference = this.judgeBy(buffer);
      if (this.patch) await this.apply(this.patch, true);
    } else await this.changing;
    if (turn !== this.attempt) return false;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    this.plug(src, 0.002, () => src.stop(soon(this.ctx) + 0.04));
    src.start();
    return (await this.awake()) && turn === this.attempt;
  }

  /** One note through the whole chain, over anything else playing. Striking the same voice again damps its last note, like a string. */
  async strike(buffer: AudioBuffer, level: number, voice: number) {
    clearTimeout(this.resting);
    const t = soon(this.ctx);
    const before = this.notes.get(voice);
    if (before) {
      before.gain.gain.setTargetAtTime(0, t, 0.004);
      before.src.stop(t + 0.03);
    }
    const src = this.ctx.createBufferSource();
    const gain = this.ctx.createGain();
    src.buffer = buffer;
    gain.gain.value = level;
    src.connect(gain).connect(this.raw);
    src.onended = () => {
      src.disconnect();
      gain.disconnect();
      if (this.notes.get(voice)?.src === src) this.notes.delete(voice);
      this.rest();
    };
    this.notes.set(voice, { src, gain });
    src.start();
    if (this.ctx.state !== "running") await this.ctx.resume();
  }

  /**
   * Live input from an audio interface or mic. False if something else was
   * started or stopped while the browser was asking for permission.
   */
  async listen(deviceId?: string): Promise<boolean> {
    const turn = this.begin();
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { ...RAW_INPUT, ...(deviceId && { deviceId: { exact: deviceId } }) } });
    if (turn !== this.attempt || this.closed) {
      stream.getTracks().forEach((t) => t.stop());
      return false;
    }
    const src = this.ctx.createMediaStreamSource(stream);
    // A guitar comes in on one side of an interface's stereo pair: add the sides, so it isn't only in one ear.
    const count = Math.max(1, stream.getAudioTracks()[0].getSettings().channelCount ?? 2);
    const split = this.ctx.createChannelSplitter(count);
    const sum = this.ctx.createGain();
    src.connect(split);
    const sides = Array.from({ length: count }, (_, i) => {
      const side = this.ctx.createGain();
      side.gain.value = this.uses(i, count) ? 1 : 0;
      split.connect(side, i);
      side.connect(sum);
      return side;
    });
    stream.getAudioTracks()[0].onended = () => { if (this.source?.stream === stream) this.ontrouble?.("unplugged"); };
    this.recent = [];
    this.dip = null;
    this.nextDip = 0;
    // Comes up gently: this is the moment a mic near a speaker starts to howl.
    this.plug(sum, 0.06, () => setTimeout(() => src.disconnect(), 60), { stream, sides });
    return (await this.awake()) && turn === this.attempt;
  }

  /** What the browser says about the live input, or null. */
  get liveInput() {
    const track = this.source?.stream?.getAudioTracks()[0];
    return track ? { label: track.label, channels: this.source!.sides!.length, processed: track.getSettings().echoCancellation === true } : null;
  }

  /** Which of the interface's inputs to use; null adds them together. */
  pickSide(side: number | null) {
    this.side = side;
    this.source?.sides?.forEach((g, i, all) => g.gain.setTargetAtTime(this.uses(i, all.length) ? 1 : 0, soon(this.ctx), 0.01));
  }
  private uses(i: number, count: number) {
    return this.side === null || this.side >= count || this.side === i;
  }

  /** A browser that wants another press first leaves this waiting for ever. */
  private async awake() {
    const running = await Promise.race([this.ctx.resume().then(() => true), wait(2000).then(() => false)]);
    if (!running && this.source) this.ontrouble?.("paused");
    return running;
  }

  private begin() {
    clearTimeout(this.resting);
    this.unplug();
    this.lastWord = performance.now();
    void this.ctx.resume();
    return ++this.attempt;
  }

  private plug(node: AudioNode, fade: number, stop: () => void, live?: Pick<Source, "stream" | "sides">) {
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(1, this.ctx.currentTime, fade);
    node.connect(gain).connect(this.raw);
    this.lastWord = performance.now();
    this.source = { gain, stop, ...live };
  }

  private unplug() {
    const s = this.source;
    this.source = null;
    this.silence(false);
    if (!s) return;
    s.gain.gain.cancelScheduledValues(this.ctx.currentTime);
    s.gain.gain.setTargetAtTime(0, soon(this.ctx), 0.006);
    s.stop();
    s.stream?.getTracks().forEach((t) => { t.onended = null; });
    setTimeout(() => { s.gain.disconnect(); s.stream?.getTracks().forEach((t) => t.stop()); }, 60);
  }

  stopSource() {
    this.attempt++;
    this.unplug();
    this.rest();
  }

  /** With nothing playing, the audio thread stops too once the tails have rung out. The next sound starts it again. */
  private rest() {
    clearTimeout(this.resting);
    if (this.source || this.notes.size) return;
    this.resting = setTimeout(() => { if (!this.source && !this.notes.size && !this.closed) void this.ctx.suspend(); }, 8000);
  }

  /** Phones and browsers pause audio for a call, a device change or a hidden tab: carry on when they allow it, and say so if they don't. */
  private revive = async () => {
    if (!this.source || document.hidden || this.closed || this.ctx.state === "running") return;
    const { source } = this;
    void this.ctx.resume().catch(() => {});
    await wait(1200);
    if (this.source === source && !document.hidden && (this.ctx.state as string) !== "running") this.ontrouble?.("paused");
  };

  /** Ends a howl. If the input has been suspiciously steady, dips the output for a quarter of a second: only an input that can hear the speakers dips with it. */
  private checkFeedback(rms: number) {
    this.recent.push(rms);
    if (this.recent.length > 30) this.recent.shift();
    const now = performance.now();
    if (this.dip) {
      if (rms < this.dip.level - 6) this.ontrouble?.("feedback");
      if (now - this.dip.at > 500) this.dip = null;
      return;
    }
    if (now < this.nextDip || !steady(this.recent) || this.outputLevel().rms < -40) return;
    this.dip = { level: rms, at: now };
    this.nextDip = now + 30_000;
    this.recent = [];
    const { gain } = this.mute, t = soon(this.ctx);
    gain.setTargetAtTime(0.06, t, 0.01);
    gain.setTargetAtTime(1, t + 0.25, 0.02);
  }
  private dip: { level: number; at: number } | null = null;
  private nextDip = 0;

  /** More than the odd dropout, three seconds out of the last five. */
  private checkDropouts() {
    const total = (this.ctx as unknown as { playbackStats: { underrunEvents: number } }).playbackStats.underrunEvents;
    this.dropped = [...this.dropped, total].slice(-6);
    if (!this.source) return void (this.dropped = [total]);
    if (this.dropped.filter((n, i, all) => i > 0 && n - all[i - 1] > 1).length < 3) return;
    this.dropped = [total];
    this.ontrouble?.("dropouts");
  }
  private dropped: number[] = [];

  /** Sends the sound to one output rather than the computer's default (""). */
  async setOutput(deviceId: string) {
    await (this.ctx as unknown as { setSinkId?: (id: string) => Promise<void> }).setSinkId?.(deviceId);
  }

  /** Cuts the output and nothing else, for tuning up. */
  silence(on: boolean) {
    this.mute.gain.cancelScheduledValues(this.ctx.currentTime);
    this.mute.gain.setTargetAtTime(on ? 0 : 1, soon(this.ctx), 0.01);
  }

  // ── Reading it ───────────────────────────────────────────────────────

  /** What the browser reports for getting sound in and out, ms. The rig itself adds about a quarter of a millisecond. */
  get latencyMs() {
    const input = (this.source?.stream?.getAudioTracks()[0].getSettings() as { latency?: number } | undefined)?.latency ?? 0;
    return Math.round(((this.ctx.baseLatency ?? 0) + (this.ctx.outputLatency ?? 0) + input) * 1000);
  }

  private outputLevel() {
    const block = this.block.subarray(0, 1024);
    this.outputTap.getFloatTimeDomainData(block);
    return levelDb(block);
  }

  levels(): Levels {
    soon(this.ctx);
    this.tap.getFloatTimeDomainData(this.block);
    const { rms, peak } = levelDb(this.block.subarray(-1024));
    // The meter shows what goes into the chain: after the Input level.
    const gain = this.patch?.input ?? 0;
    return {
      input: { rms: rms + gain, peak: peak + gain },
      output: this.outputLevel(),
      gateOpen: this.rig?.gateOpen ?? true,
      held: this.held,
      clipped: performance.now() - this.clippedAt < 1500,
    };
  }

  /** The spectrum of what you're hearing, dB per bin; bins are `ctx.sampleRate / 4096` Hz apart. */
  spectrum(out: Float32Array<ArrayBuffer>) {
    this.spectrumTap.getFloatFrequencyData(out);
  }

  /** The note coming in, Hz, or null when there isn't one clear pitch. */
  pitch(): number | null {
    this.tap.getFloatTimeDomainData(this.block);
    return detectPitch(this.block, this.ctx.sampleRate);
  }

  async dispose() {
    if (this.closed) return;
    this.closed = true;
    clearInterval(this.watch);
    clearTimeout(this.resting);
    document.removeEventListener("visibilitychange", this.revive);
    this.ctx.onstatechange = null;
    this.ontrouble = null;
    this.attempt++;
    this.source?.stream?.getTracks().forEach((t) => t.stop());
    this.source = null;
    for (const { src } of this.notes.values()) src.stop();
    this.notes.clear();
    for (const r of [this.rig, ...this.leaving]) r?.dispose();
    await this.ctx.close();
  }
}
