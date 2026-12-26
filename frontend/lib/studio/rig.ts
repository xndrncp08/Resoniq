import type { Effect, StudioPatch } from "@/lib/studio/patch";
import { VOICINGS, ampFilters, cabFilters, dbToGain, expMap, gatePedalDb, masterDb, reverbImpulse, shaperCurve, stackDb, stageDrives } from "@/lib/studio/dsp";

/**
 * One sound as a chain of Web Audio nodes. Every control in the studio that
 * claims to change the sound changes a node here:
 *
 *   input → gate → [pre-amp pedals, in order] → amp (two waveshaper stages
 *   with filters) → cabinet (speaker and mic filters, or a loaded impulse
 *   response) → [post pedals, in order] → output
 *
 * What's in the chain is fixed when it's built; turning a control glides, so it
 * never clicks. A different amp, pedal or order is a different rig, which the
 * engine (lib/studio/audio.ts) fades to. It runs the same in an offline context,
 * which is how the engine finds out how loud a sound is before you hear it.
 */

/** The audio-thread half. The name changes with the file, so a cached copy never meets newer code; tests/studio-live.test.ts checks it. */
export const WORKLETS = "/audio/drive.js?v=66b19478";

const GLIDE = 0.02;
/** Time constant of a change of sound: three quarters done in 17 ms, all of it in 60. */
export const FADE = 0.012;

type Worklet = (name: string, options: object) => AudioWorkletNode;
type Unit = { input: GainNode; output: GainNode; set: (e: Effect) => void; dispose: () => void };

// Reverb rooms already made, newest last. Making a long one takes long enough to drop a frame.
const rooms = new Map<string, AudioBuffer>();
function impulse(voice: string, seconds: number, sampleRate: number) {
  const key = `${voice}:${seconds}:${sampleRate}`;
  let room = rooms.get(key);
  if (!room) {
    const channels = reverbImpulse(voice, seconds, sampleRate);
    room = new AudioBuffer({ numberOfChannels: 2, length: channels[0].length, sampleRate });
    channels.forEach((c, i) => room!.copyToChannel(c, i));
  }
  rooms.delete(key);
  rooms.set(key, room);
  if (rooms.size > 6) rooms.delete(rooms.keys().next().value!);
  return room;
}

function biquad(ctx: BaseAudioContext, type: BiquadFilterType, frequency: number, gain = 0, Q = 0.707) {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = frequency;
  f.gain.value = gain;
  f.Q.value = Q;
  return f;
}

type Bank<K extends string> = Record<K, BiquadFilterNode>;

/** One filter node per entry of a filter set (see ampFilters and cabFilters in dsp.ts). */
function bank<K extends string>(ctx: BaseAudioContext, filters: Record<K, { type: BiquadFilterType; frequency: number; gain: number; q: number }>) {
  return Object.fromEntries(Object.entries<(typeof filters)[K]>(filters).map(([k, f]) => [k, biquad(ctx, f.type, f.frequency, f.gain, f.q)])) as Bank<K>;
}

function chain(...nodes: AudioNode[]) {
  for (let i = 0; i < nodes.length - 1; i++) nodes[i].connect(nodes[i + 1]);
}

/** Moves a parameter: straight there while a rig is being built, gliding once it's playing. */
type To = (param: AudioParam, value: number, seconds?: number) => void;

/** Wraps an effect's wet path with a click-free bypass. */
function unit(ctx: BaseAudioContext, to: To, build: (input: AudioNode, output: AudioNode) => { set: (e: Effect) => void; dispose?: () => void }, dryWhenOn = 0): Unit {
  const input = ctx.createGain();
  const output = ctx.createGain();
  const dry = ctx.createGain();
  const wetIn = ctx.createGain();
  input.connect(dry).connect(output);
  input.connect(wetIn);
  const inner = build(wetIn, output);
  return {
    input,
    output,
    set: (e) => {
      to(dry.gain, e.on ? dryWhenOn : 1);
      to(wetIn.gain, e.on ? 1 : 0);
      inner.set(e);
    },
    dispose: () => {
      inner.dispose?.();
      for (const n of [input, output, dry, wetIn]) n.disconnect();
    },
  };
}

function lfo(ctx: BaseAudioContext, target: AudioParam, amount: number, hz: number) {
  const osc = ctx.createOscillator();
  const depth = ctx.createGain();
  osc.frequency.value = hz;
  depth.gain.value = amount;
  osc.connect(depth).connect(target);
  osc.start();
  return { osc, depth };
}

function buildEffect(ctx: BaseAudioContext, e: Effect, to: To, worklet: Worklet): Unit {
  const drive = (curve: Float32Array) => worklet("resoniq-drive", { curve });
  switch (e.type) {
    case "compressor":
      return unit(ctx, to, (input, output) => {
        const comp = ctx.createDynamicsCompressor();
        comp.attack.value = 0.005;
        comp.release.value = 0.15;
        comp.knee.value = 6;
        const makeup = ctx.createGain();
        chain(input, comp, makeup, output);
        return {
          set: ({ params: p }) => {
            to(comp.threshold, -10 - p.sustain * 4);
            to(comp.ratio, 3 + p.sustain * 0.6);
            to(makeup.gain, dbToGain(stackDb(p.level) + p.sustain * 1.4));
          },
        };
      });
    case "overdrive":
      return unit(ctx, to, (input, output) => {
        // A mid-humped soft clipper: low cut before, tone filter after.
        const hp = biquad(ctx, "highpass", 320);
        const curve = (p: Effect["params"]) => shaperCurve("soft", 1 + p.drive * 1.6);
        const shaper = drive(curve(e.params));
        const tone = biquad(ctx, "lowpass", 3000);
        const level = ctx.createGain();
        const low = biquad(ctx, "lowpass", 320);
        chain(input, hp, shaper, tone, level, output);
        // Some clean low end blended back in keeps it from thinning the amp.
        const lowLevel = ctx.createGain();
        lowLevel.gain.value = 0.35;
        chain(input, low, lowLevel, level);
        let last = e.params.drive;
        return {
          set: ({ params: p }) => {
            if (p.drive !== last) shaper.port.postMessage(curve(p));
            last = p.drive;
            to(tone.frequency, expMap(p.tone, 900, 8000));
            to(level.gain, dbToGain(stackDb(p.level)));
          },
        };
      });
    case "boost":
      return unit(ctx, to, (input, output) => {
        // Clean gain with a gentle treble tilt; it pushes whatever follows it harder.
        const tilt = biquad(ctx, "highshelf", 1800);
        const level = ctx.createGain();
        chain(input, tilt, level, output);
        return {
          set: ({ params: p }) => {
            to(tilt.gain, (p.tone - 5) * 1.6);
            to(level.gain, dbToGain(p.level * 2));
          },
        };
      });
    case "distortion":
      return unit(ctx, to, (input, output) => {
        // Hard clipping with a pre-emphasis bump, then a fixed fizz filter and a sweepable one.
        const hp = biquad(ctx, "highpass", 120);
        const emph = biquad(ctx, "peaking", 900, 6, 0.7);
        const curve = (p: Effect["params"]) => shaperCurve("hard", expMap(p.drive, 2, 250));
        const shaper = drive(curve(e.params));
        const fizz = biquad(ctx, "lowpass", 7000);
        const tone = biquad(ctx, "lowpass", 3000);
        const level = ctx.createGain();
        chain(input, hp, emph, shaper, fizz, tone, level, output);
        let last = e.params.drive;
        return {
          set: ({ params: p }) => {
            if (p.drive !== last) shaper.port.postMessage(curve(p));
            last = p.drive;
            to(tone.frequency, expMap(p.tone, 1200, 9000));
            to(level.gain, dbToGain(stackDb(p.level) - 6));
          },
        };
      });
    case "fuzz":
      return unit(ctx, to, (input, output) => {
        // Exponential clipping, then a tone control that fades from a low-pass to a high-pass (scooping the mids between).
        const curve = (p: Effect["params"]) => shaperCurve("fuzz", expMap(p.drive, 3, 400));
        const shaper = drive(curve(e.params));
        const lo = biquad(ctx, "lowpass", 700);
        const hi = biquad(ctx, "highpass", 1300);
        const loG = ctx.createGain();
        const hiG = ctx.createGain();
        const level = ctx.createGain();
        chain(input, shaper);
        chain(shaper, lo, loG, level);
        chain(shaper, hi, hiG, level);
        level.connect(output);
        let last = e.params.drive;
        return {
          set: ({ params: p }) => {
            if (p.drive !== last) shaper.port.postMessage(curve(p));
            last = p.drive;
            to(loG.gain, 1 - p.tone / 10);
            to(hiG.gain, (p.tone / 10) * 1.4);
            to(level.gain, dbToGain(stackDb(p.level) - 4));
          },
        };
      });
    case "wah":
      return unit(ctx, to, (input, output) => {
        // A resonant low-pass swept by the pedal position (or by an LFO in Auto).
        const filter = biquad(ctx, "lowpass", 900, 0, 7);
        const trim = ctx.createGain();
        trim.gain.value = 0.55;
        chain(input, filter, trim, output);
        const sweep = lfo(ctx, filter.frequency, 0, 1);
        return {
          set: ({ params: p, voice }) => {
            const centre = expMap(p.position, 380, 2200);
            to(filter.frequency, centre);
            to(sweep.osc.frequency, expMap(p.rate, 0.3, 6));
            to(sweep.depth.gain, voice === "Auto" ? centre * 0.75 * (p.depth / 10) : 0);
            to(filter.Q, 3 + (p.depth / 10) * 6);
          },
          dispose: () => sweep.osc.stop(),
        };
      });
    case "gate":
      return unit(ctx, to, (input, output) => {
        const settings = ({ params: p }: Effect) => ({ on: true, threshold: gatePedalDb(p.threshold), release: expMap(p.release, 0.01, 0.3) });
        const gate = worklet("resoniq-gate", { window: 512, ...settings(e) });
        chain(input, gate, output);
        return { set: (next) => gate.port.postMessage(settings(next)) };
      });
    case "eq":
      return unit(ctx, to, (input, output) => {
        const bands = ([["b100", 100], ["b250", 250], ["b500", 500], ["b1k", 1000], ["b2k", 2000], ["b4k", 4000]] as const).map(([key, hz]) => ({ key, f: biquad(ctx, "peaking", hz, 0, 1.1) }));
        const level = ctx.createGain();
        chain(input, ...bands.map((b) => b.f), level, output);
        return {
          set: ({ params: p }) => {
            for (const b of bands) to(b.f.gain, stackDb(p[b.key]));
            to(level.gain, dbToGain(stackDb(p.level)));
          },
        };
      });
    case "flanger":
      return unit(ctx, to, (input, output) => {
        const delay = ctx.createDelay(0.02);
        delay.delayTime.value = 0.003;
        const regen = ctx.createGain();
        const wet = ctx.createGain();
        chain(input, delay, wet, output);
        chain(delay, regen, delay);
        const mod = lfo(ctx, delay.delayTime, 0.002, 0.3);
        return {
          set: ({ params: p }) => {
            to(mod.osc.frequency, expMap(p.rate, 0.05, 2.5));
            to(mod.depth.gain, 0.0002 + (p.depth / 10) * 0.0026);
            to(regen.gain, (p.feedback / 10) * 0.85);
            to(wet.gain, p.mix / 10);
          },
          dispose: () => mod.osc.stop(),
        };
      }, 1);
    case "chorus":
      return unit(ctx, to, (input, output) => {
        const delay = ctx.createDelay(0.05);
        delay.delayTime.value = 0.014;
        const wet = ctx.createGain();
        chain(input, delay, wet, output);
        const mod = lfo(ctx, delay.delayTime, 0.002, 0.8);
        return {
          set: ({ params: p }) => {
            to(mod.osc.frequency, expMap(p.rate, 0.1, 3.5));
            to(mod.depth.gain, 0.0003 + (p.depth / 10) * 0.004);
            to(wet.gain, p.mix / 10);
          },
          dispose: () => mod.osc.stop(),
        };
      }, 1);
    case "phaser":
      return unit(ctx, to, (input, output) => {
        const stages = [0, 1, 2, 3].map(() => biquad(ctx, "allpass", 700, 0, 0.5));
        const wet = ctx.createGain();
        wet.gain.value = 0.5;
        chain(input, ...stages, wet, output);
        const osc = ctx.createOscillator();
        const depths = stages.map((s) => {
          const g = ctx.createGain();
          osc.connect(g).connect(s.frequency);
          return g;
        });
        osc.start();
        return {
          set: ({ params: p }) => {
            to(osc.frequency, expMap(p.rate, 0.05, 4));
            for (const g of depths) to(g.gain, 100 + (p.depth / 10) * 600);
          },
          dispose: () => osc.stop(),
        };
      }, 0.5);
    case "tremolo":
      return unit(ctx, to, (input, output) => {
        const vca = ctx.createGain();
        vca.gain.value = 0;
        const offset = ctx.createConstantSource();
        offset.connect(vca.gain);
        offset.start();
        const mod = lfo(ctx, vca.gain, 0.3, 5);
        chain(input, vca, output);
        return {
          set: ({ params: p }) => {
            const depth = p.depth / 20;
            to(offset.offset, 1 - depth);
            to(mod.depth.gain, depth);
            to(mod.osc.frequency, expMap(p.rate, 1, 12));
          },
          dispose: () => { mod.osc.stop(); offset.stop(); },
        };
      });
    case "delay":
      return unit(ctx, to, (input, output) => {
        const a = ctx.createDelay(2.5);
        const b = ctx.createDelay(2.5);
        const feedback = ctx.createGain();
        const tone = biquad(ctx, "lowpass", 2500);
        const wet = ctx.createGain();
        const second = ctx.createGain();
        chain(input, a, tone, feedback, a);
        tone.connect(wet).connect(output);
        input.connect(b).connect(second).connect(wet);
        const wow = lfo(ctx, a.delayTime, 0, 0.4);
        return {
          set: ({ params: p, voice }) => {
            const time = expMap(p.time, 0.04, 1.2);
            to(a.delayTime, time, 0.08);
            to(b.delayTime, Math.min(2.4, time * 1.5), 0.08);
            to(feedback.gain, (p.feedback / 10) * 0.85);
            to(wet.gain, p.mix / 10);
            to(tone.frequency, voice === "Analog" ? 2500 : voice === "Tape" ? 4200 : 9000);
            to(wow.depth.gain, voice === "Tape" ? 0.0015 : 0);
            to(second.gain, voice === "Dual" ? 0.6 : 0);
          },
          dispose: () => wow.osc.stop(),
        };
      }, 1);
    case "reverb":
      return unit(ctx, to, (input, output) => {
        const wet = ctx.createGain();
        wet.connect(output);
        let key = "";
        let timer: ReturnType<typeof setTimeout> | undefined;
        let feed: GainNode | undefined;
        // Another room takes over what's coming in, while the last one's tail rings out.
        const move = (voice: string, decay: number) => {
          const conv = ctx.createConvolver();
          conv.buffer = impulse(voice, expMap(decay, 0.3, 6), ctx.sampleRate);
          const before = feed;
          feed = ctx.createGain();
          chain(input, feed, conv, wet);
          if (!before) return;
          feed.gain.value = 0;
          feed.gain.setTargetAtTime(1, ctx.currentTime, FADE);
          before.gain.setTargetAtTime(0, ctx.currentTime, FADE);
          setTimeout(() => input.disconnect(before), 200);
        };
        return {
          set: ({ params: p, voice = "Room" }) => {
            to(wet.gain, (p.mix / 10) * 0.8);
            const next = `${voice}:${p.decay}`;
            if (next === key) return;
            const first = !key;
            key = next;
            // Making the impulse is the one expensive edit; wait for the knob to settle.
            clearTimeout(timer);
            if (first) move(voice, p.decay);
            else timer = setTimeout(() => move(voice, p.decay), 120);
          },
          dispose: () => clearTimeout(timer),
        };
      }, 1);
  }
}

/** How long a sound goes on after the playing stops: its echoes and reverb down to −40 dB, at most 4 seconds. */
function tail(effects: Effect[]) {
  const lengths = effects.filter((e) => e.on && e.placement === "post").map(({ type, params: p }) => {
    if (type === "reverb") return expMap(p.decay, 0.3, 6) * 0.67;
    if (type === "delay") return expMap(p.time, 0.04, 1.2) * (1.5 + 2 / -Math.log10(Math.max(0.01, (p.feedback / 10) * 0.85)));
    return 0;
  });
  return Math.min(4, Math.max(0, ...lengths));
}

/** What can't change without building another rig. */
const layout = (p: StudioPatch) => [p.amp.model, ...p.effects.map((e) => `${e.id}:${e.type}:${e.placement}`)].join("|");

export class Rig {
  readonly input: GainNode;
  /** Silent until `enter`. */
  readonly output: GainNode;
  /** Resolves once the audio thread has every part of this rig running. */
  readonly ready: Promise<unknown>;
  gateOpen = true;
  /** Called if a part of this rig stops making sense (a filter can end up with NaN in its memory, and never recover). */
  onbroken: (() => void) | null = null;
  private readonly layout: string;
  private building = true;
  readonly worklets: AudioWorkletNode[] = [];
  private gate: AudioWorkletNode;
  private amp: Bank<keyof ReturnType<typeof ampFilters>> & { s1: AudioWorkletNode; s2: AudioWorkletNode; master: GainNode };
  private cab: Bank<keyof ReturnType<typeof cabFilters>> & { filterOut: GainNode; irOut: GainNode };
  private postHead: GainNode;
  private level: GainNode;
  private units: Unit[];
  private shapers: string;

  constructor(private readonly ctx: BaseAudioContext, public patch: StudioPatch, private readonly ir: AudioBuffer | null = null) {
    const waits: Promise<void>[] = [];
    const worklet: Worklet = (name, processorOptions) => {
      const node = new AudioWorkletNode(ctx, name, { processorOptions });
      this.worklets.push(node);
      waits.push(new Promise((ok) => node.port.addEventListener("message", () => ok(), { once: true })));
      node.port.addEventListener("message", ({ data }) => { if (data === "broken") this.onbroken?.(); });
      node.port.start();
      return node;
    };
    this.layout = layout(patch);
    this.input = ctx.createGain();
    this.gate = worklet("resoniq-gate", { window: 1024, ...gateSettings(patch) });
    this.gate.port.addEventListener("message", ({ data }) => { if (typeof data === "boolean") this.gateOpen = data; });
    const [s1, s2] = curves(patch).map((curve) => worklet("resoniq-drive", { curve }));
    this.shapers = drives(patch);
    const a = (this.amp = { ...bank(ctx, ampFilters(patch)), s1, s2, master: ctx.createGain() });
    const c = (this.cab = { ...bank(ctx, cabFilters(patch)), filterOut: ctx.createGain(), irOut: ctx.createGain() });
    this.postHead = ctx.createGain();
    this.level = ctx.createGain();
    this.output = ctx.createGain();
    this.output.gain.value = 0;
    this.units = patch.effects.map((e) => buildEffect(ctx, e, this.to, worklet));
    const side = (post: boolean) => patch.effects.flatMap((e, i) => ((e.placement === "post") === post ? [this.units[i]] : []));
    const through = (from: AudioNode, units: Unit[], end: AudioNode) => {
      let node = from;
      for (const u of units) { node.connect(u.input); node = u.output; }
      node.connect(end);
    };
    this.input.connect(this.gate);
    through(this.gate, side(false), a.tight);
    chain(a.tight, a.bright, a.push, s1, a.inter, s2, a.fizz, a.bass, a.mid, a.treble, a.presence, a.depth, a.master);
    // Two cabinets in parallel, one silent: the filter model, and the convolver for a loaded impulse response.
    chain(a.master, c.hp, c.thump, c.mid, c.speakerPeak, c.speakerLow, c.lp, c.proximity, c.presence, c.filterOut, this.postHead);
    if (ir) {
      const conv = ctx.createConvolver();
      conv.normalize = false;
      conv.buffer = ir;
      chain(a.master, conv, c.irOut, this.postHead);
    }
    through(this.postHead, side(true), this.level);
    this.level.connect(this.output);
    this.set(patch);
    this.building = false;
    this.ready = Promise.all(waits);
  }

  private to: To = (param, value, seconds = GLIDE) => {
    if (this.building) param.value = value;
    else param.setTargetAtTime(value, this.ctx.currentTime, seconds);
  };

  /** Whether this rig can become that sound by turning its own controls. */
  fits(patch: StudioPatch) {
    return this.layout === layout(patch);
  }

  /** Brings every control in line with a patch that `fits`. */
  set(p: StudioPatch) {
    const { to } = this;
    this.patch = p;
    to(this.input.gain, dbToGain(p.input));
    to(this.level.gain, dbToGain(p.output));
    this.gate.port.postMessage(gateSettings(p));
    const a = this.amp;
    if (drives(p) !== this.shapers) {
      this.shapers = drives(p);
      const [first, second] = curves(p);
      a.s1.port.postMessage(first);
      a.s2.port.postMessage(second);
    }
    const setFilters = <K extends string>(nodes: Bank<NoInfer<K>>, filters: Record<K, { frequency: number; gain: number }>) => {
      for (const k in filters) {
        to(nodes[k].frequency, filters[k].frequency);
        to(nodes[k].gain, filters[k].gain);
      }
    };
    setFilters(a, ampFilters(p));
    // Waveshapers output near full scale at any gain; −10 dB leaves headroom for the cab's resonances and the effects.
    to(a.master.gain, dbToGain(masterDb(p.amp.master) - 10));
    setFilters(this.cab, cabFilters(p));
    const useIr = this.ir !== null && p.cab.on;
    to(this.cab.filterOut.gain, useIr ? 0 : 1);
    to(this.cab.irOut.gain, useIr ? 1 : 0);
    p.effects.forEach((e, i) => this.units[i].set(e));
  }

  /** Comes in, or changes level, at a gain in dB. */
  enter(db: number, seconds = FADE) {
    this.output.gain.setTargetAtTime(dbToGain(db), this.ctx.currentTime, seconds);
  }

  /** Bows out: nothing new gets past the cabinet, the echoes and reverb after it ring on, then it takes itself apart. */
  leave() {
    const rest = tail(this.patch.effects);
    this.postHead.gain.setTargetAtTime(0, this.ctx.currentTime, FADE);
    // The amp is most of the work, and nobody can hear it any more.
    setTimeout(() => { this.input.disconnect(); this.retire(); }, 150);
    setTimeout(() => this.hush(), 150 + rest * 1000);
  }

  /** Gone within a tenth of a second, tails and all. */
  hush() {
    this.output.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02);
    setTimeout(() => this.dispose(), 150);
  }

  private retire() {
    for (const w of this.worklets) w.port.postMessage(null);
  }

  dispose() {
    this.retire();
    // An open port keeps its node, and through it the whole rig, in memory for good.
    setTimeout(() => { for (const w of this.worklets) w.port.close(); }, 500);
    for (const u of this.units) u.dispose();
    for (const n of [this.input, this.gate, ...Object.values(this.amp), ...Object.values(this.cab), this.postHead, this.level, this.output]) n.disconnect();
  }
}

const gateSettings = (p: StudioPatch) => ({ on: p.gate.on, threshold: p.gate.threshold, release: 0.04 });

/** What the amp's two transfer curves depend on. */
const drives = (p: StudioPatch) => `${p.amp.model}:${p.amp.gain}`;
function curves({ amp }: StudioPatch) {
  const v = VOICINGS[amp.model];
  const [d1, d2] = stageDrives(v, amp.gain);
  return [shaperCurve(v.stage1, d1), shaperCurve(v.stage2, d2, v.rectify)];
}
