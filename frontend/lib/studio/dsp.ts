import type { Filter } from "@/lib/eq";
import type { AmpModelId, CabModelId, MicId, SpeakerId, StudioPatch } from "@/lib/studio/patch";

/**
 * The math behind the studio's audio, kept free of Web Audio so it can be
 * tested. Everything here is Resoniq's own: a two-stage waveshaper "amp"
 * with filter voicings, filter-based cabinets and generated reverb
 * impulses. None of it models a real amplifier, pedal or speaker.
 */

export type Curve = "soft" | "asym" | "hard" | "fuzz";

export type Voicing = {
  /** Total drive at gain 0 and gain 10 (exponential between). */
  drive: [number, number];
  stage1: Curve;
  stage2: Curve;
  /** 0..1 blend of full-wave rectification into stage 2 (octave-up shimmer). */
  rectify: number;
  /** Pre-drive mid push. */
  midHz: number;
  midDb: number;
  /** Low cut between stages; Tight raises it. */
  interstageHz: number;
  tightHz: number;
  /** Tone-stack mid centre. */
  stackMidHz: number;
  /** Fizz roll-off after the second stage. */
  lowpassHz: number;
  /** A "Cut" control: raising it removes top end instead of adding it. */
  cutControl?: boolean;
};

export const VOICINGS: Record<AmpModelId, Voicing> = {
  atlas: { drive: [0.3, 4], stage1: "soft", stage2: "soft", rectify: 0, midHz: 500, midDb: -2, interstageHz: 35, tightHz: 110, stackMidHz: 420, lowpassHz: 12000 },
  juniper: { drive: [1.5, 80], stage1: "asym", stage2: "asym", rectify: 0, midHz: 1200, midDb: 2, interstageHz: 45, tightHz: 130, stackMidHz: 800, lowpassHz: 6000 },
  bellwether: { drive: [1, 60], stage1: "soft", stage2: "asym", rectify: 0, midHz: 2200, midDb: 4, interstageHz: 80, tightHz: 150, stackMidHz: 1000, lowpassHz: 9500, cutControl: true },
  monarch: { drive: [0.6, 130], stage1: "soft", stage2: "soft", rectify: 0, midHz: 700, midDb: 4, interstageHz: 65, tightHz: 120, stackMidHz: 700, lowpassHz: 7500 },
  foundry: { drive: [3, 700], stage1: "hard", stage2: "hard", rectify: 0, midHz: 1600, midDb: 1, interstageHz: 110, tightHz: 200, stackMidHz: 500, lowpassHz: 6000 },
  halcyon: { drive: [1, 45], stage1: "asym", stage2: "soft", rectify: 0, midHz: 800, midDb: 3, interstageHz: 70, tightHz: 150, stackMidHz: 750, lowpassHz: 7500 },
  basalt: { drive: [2, 420], stage1: "hard", stage2: "hard", rectify: 0, midHz: 1400, midDb: 2, interstageHz: 90, tightHz: 180, stackMidHz: 650, lowpassHz: 6500 },
  gilded: { drive: [1, 90], stage1: "soft", stage2: "asym", rectify: 0, midHz: 1000, midDb: 4, interstageHz: 60, tightHz: 140, stackMidHz: 900, lowpassHz: 8000 },
  lumen: { drive: [0.35, 5], stage1: "soft", stage2: "soft", rectify: 0, midHz: 600, midDb: 0, interstageHz: 40, tightHz: 120, stackMidHz: 600, lowpassHz: 11000 },
  prism: { drive: [2, 140], stage1: "fuzz", stage2: "soft", rectify: 0.35, midHz: 900, midDb: 3, interstageHz: 80, tightHz: 160, stackMidHz: 900, lowpassHz: 7000 },
};

/** Gain knob (0–10) → total drive, split across the two stages (first stage does more). */
export function stageDrives(v: Voicing, gain: number): [number, number] {
  const [lo, hi] = v.drive;
  const total = lo * Math.pow(hi / lo, Math.max(0, Math.min(10, gain)) / 10);
  return [Math.pow(total, 0.6), Math.pow(total, 0.4)];
}

/** A transfer curve for a WaveShaperNode. Drive lives in the curve (inputs beyond ±1 would just clip). */
export function shaperCurve(curve: Curve, drive: number, rectify = 0, points = 2048): Float32Array<ArrayBuffer> {
  const out = new Float32Array(points);
  const d = Math.max(0.05, drive);
  const norm = (f: (x: number) => number) => {
    const peak = Math.max(Math.abs(f(1)), Math.abs(f(-1)), 1e-6);
    return (x: number) => f(x) / peak;
  };
  const shapes: Record<Curve, (x: number) => number> = {
    soft: (x) => Math.tanh(d * x),
    // Positive half clips harder than negative: even harmonics, like a single-ended stage.
    asym: (x) => (x >= 0 ? Math.tanh(d * x) : 0.85 * Math.tanh(0.7 * d * x)),
    hard: (x) => (2 / Math.PI) * Math.atan(2.2 * d * x),
    fuzz: (x) => Math.sign(x) * (1 - Math.exp(-1.6 * d * Math.abs(x))),
  };
  const f = norm(shapes[curve]);
  for (let i = 0; i < points; i++) {
    const x = (i / (points - 1)) * 2 - 1;
    const y = f(x);
    // Rectification folds the wave upward (an octave up); the interstage low cut removes the DC it adds.
    out[i] = rectify > 0 ? (1 - rectify) * y + rectify * (Math.abs(y) * 2 - 1) : y;
  }
  return out;
}

/**
 * The output's hard ceiling. A DynamicsCompressor isn't a brickwall (fast
 * transients slip past it), so the last stage is this transfer curve:
 * exactly linear below `knee`, then a smooth tanh shoulder that can never
 * exceed `ceiling`. A WaveShaper clamps inputs beyond ±1 to the curve's ends,
 * so even overs far above 0 dBFS come out at most at the ceiling (−0.63 dBFS,
 * leaving room for the oversampling filters' small overshoot).
 */
export function ceilingCurve(knee = 0.82, ceiling = 0.93, points = 4097): Float32Array<ArrayBuffer> {
  const out = new Float32Array(points);
  const room = ceiling - knee;
  for (let i = 0; i < points; i++) {
    const x = (i / (points - 1)) * 2 - 1;
    const a = Math.abs(x);
    out[i] = a <= knee ? x : Math.sign(x) * (knee + room * Math.tanh((a - knee) / room));
  }
  return out;
}

/** Tone-stack knob (0–10, 5 = flat) → dB. */
export const stackDb = (knob: number, range = 12) => ((Math.max(0, Math.min(10, knob)) - 5) / 5) * range;
/** Level-style knob (master): 5 is unity, ±15 dB at the ends. */
export const masterDb = (knob: number) => (Math.max(0, Math.min(10, knob)) - 5) * 3;
export const dbToGain = (db: number) => Math.pow(10, db / 20);
// How far each audio clock has been seen ahead of the page's, in this couple of seconds and the last.
const leads = new WeakMap<BaseAudioContext, { best: number; last: number; since: number }>();
/**
 * When to begin a fade: 10 ms from now. A fade asked for in the past begins
 * part of the way through, which clicks. Firefox makes that easy: while the page
 * is busy (drawing an amp, say) its `currentTime` stands still, and falls 25 ms
 * or more behind what's playing. The page's own clock doesn't, so "now" is
 * worked out from that. The engine asks every so often to keep the two in step.
 */
export function soon(ctx: BaseAudioContext) {
  const time = ctx.currentTime, page = performance.now() / 1000;
  if (ctx.state !== "running" || !time) {
    leads.delete(ctx);
    return time + 0.01;
  }
  const lead = time - page, seen = leads.get(ctx) ?? { best: lead, last: lead, since: page };
  if (page - seen.since > 2) Object.assign(seen, { last: seen.best, best: lead, since: page });
  seen.best = Math.max(seen.best, lead);
  leads.set(ctx, seen);
  // No more than a tenth of a second: after a dropout the audio clock really is behind.
  return time + 0.01 + Math.min(0.1, Math.max(seen.best, seen.last) - lead);
}
/** Exponential knob mapping between two positive values. */
export const expMap = (knob: number, lo: number, hi: number) => lo * Math.pow(hi / lo, Math.max(0, Math.min(10, knob)) / 10);

export type CabVoicing = { highpassHz: number; thumpDb: number; midHz: number; midDb: number; lowpassHz: number };
export const CAB_VOICINGS: Record<CabModelId, CabVoicing> = {
  "4x12-closed": { highpassHz: 75, thumpDb: 4, midHz: 2500, midDb: 3, lowpassHz: 5500 },
  "2x12-open": { highpassHz: 90, thumpDb: 1.5, midHz: 1800, midDb: 2, lowpassHz: 6500 },
  "1x12-open": { highpassHz: 105, thumpDb: 0.5, midHz: 1200, midDb: 2.5, lowpassHz: 5000 },
  "2x12-closed": { highpassHz: 80, thumpDb: 3, midHz: 2200, midDb: 3, lowpassHz: 5800 },
  "4x10-open": { highpassHz: 95, thumpDb: 1, midHz: 2800, midDb: 2, lowpassHz: 7000 },
  "1x10-open": { highpassHz: 130, thumpDb: 0, midHz: 1000, midDb: 4, lowpassHz: 4600 },
};

/** How a speaker re-voices its cabinet: one peak, a low shelf and a scaled roll-off. "stock" changes nothing. */
export type SpeakerVoicing = { peakHz: number; peakDb: number; lowDb: number; lowpassScale: number };
export const SPEAKER_VOICINGS: Record<SpeakerId, SpeakerVoicing> = {
  stock: { peakHz: 2000, peakDb: 0, lowDb: 0, lowpassScale: 1 },
  "ceramic-25": { peakHz: 1500, peakDb: 2.5, lowDb: 0.5, lowpassScale: 0.9 },
  "ceramic-70": { peakHz: 2800, peakDb: 4, lowDb: 1.5, lowpassScale: 1 },
  "alnico-15": { peakHz: 3600, peakDb: 3, lowDb: -2, lowpassScale: 1.1 },
  "american-12": { peakHz: 700, peakDb: -3.5, lowDb: 1, lowpassScale: 1.25 },
  "neo-100": { peakHz: 1000, peakDb: 0, lowDb: -1, lowpassScale: 1.2 },
};

/**
 * Mic placement: toward the speaker's edge (10) darkens the top end; backing
 * off (10) loses the close-mic bass build-up.
 */
export function micFilters(position: number, distance: number, mic: MicId = "dynamic") {
  const p = Math.max(0, Math.min(10, position)) / 10;
  const d = Math.max(0, Math.min(10, distance)) / 10;
  // A ribbon is darker with more proximity bass; a condenser brighter with less.
  const m = mic === "ribbon" ? { lp: 0.75, presence: -3, proximity: 1.5 } : mic === "condenser" ? { lp: 1.25, presence: 2, proximity: 0.6 } : { lp: 1, presence: 0, proximity: 1 };
  const proximity = 4 - 6 * d;
  return { lowpassScale: (1 - 0.45 * p) * m.lp, presenceDb: 3 - 6 * p + m.presence, proximityDb: proximity > 0 ? proximity * m.proximity : proximity };
}

const filter = (type: Filter["type"], frequency: number, gain = 0, q = 0.707) => ({ type, frequency, gain, q });

/**
 * Every filter in the amp and the cabinet at a patch's settings. The audio
 * engine sets its nodes from these and the studio draws its response curve
 * from them, so the curve is the filtering you hear.
 */
export function ampFilters({ amp }: Pick<StudioPatch, "amp">) {
  const v = VOICINGS[amp.model];
  return {
    tight: filter("highpass", amp.tight ? v.tightHz : 40),
    bright: filter("highshelf", 2500, amp.bright ? 6 : 0),
    push: filter("peaking", v.midHz, v.midDb, 0.9),
    inter: filter("highpass", amp.tight ? v.tightHz : v.interstageHz),
    fizz: filter("lowpass", v.lowpassHz),
    bass: filter("lowshelf", 110, stackDb(amp.bass)),
    mid: filter("peaking", v.stackMidHz, stackDb(amp.mid), 0.8),
    treble: filter("highshelf", 3200, stackDb(amp.treble)),
    presence: filter("highshelf", 5200, v.cutControl ? -stackDb(amp.presence, 9) : stackDb(amp.presence, 9)),
    depth: filter("lowshelf", 90, stackDb(amp.depth, 9)),
  };
}

export function cabFilters({ cab }: Pick<StudioPatch, "cab">) {
  const v = CAB_VOICINGS[cab.model];
  const sp = SPEAKER_VOICINGS[cab.speaker];
  const mic = micFilters(cab.micPosition, cab.micDistance, cab.mic);
  const on = (db: number) => (cab.on ? db : 0);
  return {
    hp: filter("highpass", cab.on ? v.highpassHz : 10),
    thump: filter("peaking", 110, on(v.thumpDb), 1.2),
    mid: filter("peaking", v.midHz, on(v.midDb), 1),
    speakerPeak: filter("peaking", sp.peakHz, on(sp.peakDb), 1.1),
    speakerLow: filter("lowshelf", 120, on(sp.lowDb)),
    lp: filter("lowpass", cab.on ? Math.min(20000, v.lowpassHz * sp.lowpassScale * mic.lowpassScale) : 20000, 0, 0.9),
    proximity: filter("lowshelf", 150, on(mic.proximityDb)),
    presence: filter("peaking", 3200, on(mic.presenceDb), 1.4),
  };
}

/** The gate pedal's 0–10 threshold in dBFS (same scale as the TANK-G mapping). */
export const gatePedalDb = (knob: number) => -80 + Math.max(0, Math.min(10, knob)) * 5;

/**
 * A reverb impulse: decaying noise shaped per voice. Room is short and dense,
 * Spring adds a periodic metallic flutter, Plate is bright and instantly dense,
 * Hall waits a moment and darkens as it decays, Cloud swells in slowly.
 * Stereo, so the tail spreads across both speakers.
 */
export function reverbImpulse(voice: string, seconds: number, sampleRate: number, seed = 1): [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>] {
  const n = Math.max(1, Math.round(seconds * sampleRate));
  let s = seed;
  const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1;
  const channels: [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>] = [new Float32Array(n), new Float32Array(n)];
  for (const ch of channels) {
    let lp = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sampleRate;
      let env = Math.exp((-6.9 * t) / seconds); // −60 dB at `seconds`
      let x = rand();
      if (voice === "Spring") x *= 1 + 0.6 * Math.sin(2 * Math.PI * 34 * t);
      if (voice === "Cloud") {
        env *= 1 - Math.exp(-t / 0.18);
        lp += 0.25 * (x - lp);
        x = lp * 2.2;
      }
      if (voice === "Room" && t < 0.06) env *= 0.6 + 0.4 * Math.sin(t * 900);
      if (voice === "Plate") env *= 0.8;
      if (voice === "Hall") {
        if (t < 0.025) env = 0;
        // The tail loses its top end over time, as air absorbs it in a large room.
        lp += (0.7 - 0.55 * Math.min(1, t / seconds)) * (x - lp);
        x = lp * 1.5;
      }
      ch[i] = x * env;
    }
  }
  return channels;
}

/**
 * A short synthesized DI guitar riff (Karplus-Strong plucked strings): palm-
 * muted chugs, power chords and a little lead, so the chain can be heard
 * without uploading anything. Peaks around −6 dBFS, like a real DI.
 */
export function demoRiff(sampleRate: number, bpm = 112): Float32Array<ArrayBuffer> {
  const beat = 60 / bpm;
  const E2 = 82.41;
  const st = (n: number) => E2 * Math.pow(2, n / 12);
  type Note = { at: number; freqs: number[]; len: number; mute: boolean };
  const notes: Note[] = [];
  const chug = (bar: number, root: number) => {
    for (let i = 0; i < 6; i++) notes.push({ at: bar * 4 * beat + i * beat * 0.5, freqs: [st(root), st(root + 7)], len: beat * 0.45, mute: true });
    notes.push({ at: bar * 4 * beat + 3 * beat, freqs: [st(root), st(root + 7), st(root + 12)], len: beat * 1.2, mute: false });
  };
  chug(0, 0); chug(1, 3); chug(2, 5); chug(3, -2);
  [12, 15, 17, 19, 17, 15, 12, 10].forEach((n, i) => notes.push({ at: 16 * beat + i * beat * 0.5, freqs: [st(n + 12)], len: beat * 0.5, mute: false }));
  notes.push({ at: 20 * beat, freqs: [st(0), st(7), st(12)], len: beat * 3.5, mute: false });
  const total = Math.ceil((24 * beat) * sampleRate);
  const out = new Float32Array(total);
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  for (const note of notes) {
    for (const [k, f] of note.freqs.entries()) {
      const period = Math.max(2, Math.round(sampleRate / f));
      const line = new Float32Array(period);
      for (let i = 0; i < period; i++) line[i] = rand();
      const damp = note.mute ? 0.965 : 0.996;
      const start = Math.round((note.at + k * 0.006) * sampleRate);
      const len = Math.round(note.len * sampleRate);
      let idx = 0;
      for (let i = 0; i < len && start + i < total; i++) {
        const next = (idx + 1) % period;
        const v = line[idx];
        line[idx] = damp * 0.5 * (v + line[next]);
        idx = next;
        // A short fade at the end of each note avoids clicks.
        const fade = Math.min(1, (len - i) / (0.01 * sampleRate));
        out[start + i] += v * 0.35 * fade;
      }
    }
  }
  let peak = 0;
  for (const v of out) peak = Math.max(peak, Math.abs(v));
  const gain = 0.5 / (peak || 1);
  for (let i = 0; i < total; i++) out[i] *= gain;
  return out;
}

/** RMS and peak of a block, in dBFS (−100 floor). */
export function levelDb(block: Float32Array): { rms: number; peak: number } {
  let sum = 0;
  let peak = 0;
  for (const v of block) {
    sum += v * v;
    peak = Math.max(peak, Math.abs(v));
  }
  const db = (x: number) => (x > 1e-5 ? 20 * Math.log10(x) : -100);
  return { rms: db(Math.sqrt(sum / Math.max(1, block.length))), peak: db(peak) };
}
