/**
 * A plucked string, twice: the sound (a tuned Karplus–Strong loop, the same
 * idea as demoRiff) and the shape you see (the standing waves of an ideal
 * string). Pure maths, so the landing page's strings can be tested.
 */

/** Open chords as they're fretted, low string to high. Fret numbers; null is a muted string. */
export const CHORDS = {
  Em: [0, 2, 2, 0, 0, 0],
  C: [3, 3, 2, 0, 1, 0],
  G: [3, 2, 0, 0, 3, 3],
  D: [2, 0, 0, 2, 3, 2],
} as const;
export type ChordName = keyof typeof CHORDS;
export const CHORD_NAMES = Object.keys(CHORDS) as ChordName[];
export const STRING_NAMES = ["low E", "A", "D", "G", "B", "high E"] as const;

// Standard tuning, low to high (Hz).
const OPEN = [82.41, 110, 146.83, 196, 246.94, 329.63];
export const stringHz = (chord: ChordName, i: number) => OPEN[i] * 2 ** (CHORDS[chord][i] / 12);

/** One note of a plucked string at −12 dBFS peak, ringing out over `seconds`. */
export function pluckedString(sampleRate: number, hz: number, seconds = 3.5): Float32Array<ArrayBuffer> {
  // The loop is `period` samples plus half a sample from the averaging filter; an allpass makes up the fraction, so chords stay in tune.
  const exact = sampleRate / hz - 0.5;
  const period = Math.floor(exact - 0.1);
  const frac = exact - period;
  const c = (1 - frac) / (1 + frac);
  const line = new Float32Array(period);
  let seed = 11 + Math.round(hz);
  let smooth = 0;
  for (let i = 0; i < period; i++) {
    seed = (seed * 16807) % 2147483647;
    smooth += 0.55 * ((seed / 2147483647) * 2 - 1 - smooth);
    line[i] = smooth;
  }
  // Plucked an eighth of the way along: that comb is what makes it sound like a pick and not a harp.
  const pick = Math.max(1, Math.round(period / 8));
  const excited = line.map((v, i) => v - line[(i + pick) % period]);
  const mean = excited.reduce((s, v) => s + v, 0) / period;
  for (let i = 0; i < period; i++) line[i] = excited[i] - mean;

  const out = new Float32Array(Math.round(sampleRate * seconds));
  const damp = 0.001 ** (1 / (hz * seconds * 1.15));
  let idx = 0, last = 0, x1 = 0, y1 = 0, peak = 0;
  for (let i = 0; i < out.length; i++) {
    const v = line[idx];
    const avg = damp * 0.5 * (v + last);
    last = v;
    const y = c * (avg - y1) + x1;
    x1 = avg;
    y1 = y;
    line[idx] = y;
    idx = (idx + 1) % period;
    out[i] = v * Math.min(1, (out.length - i) / (0.05 * sampleRate));
    peak = Math.max(peak, Math.abs(out[i]));
  }
  for (let i = 0; i < out.length; i++) out[i] *= 0.25 / (peak || 1);
  return out;
}

// ── The shape ──────────────────────────────────────────────────────────

/** Harmonics drawn. Six is enough for a visible corner where the string is held. */
export const MODES = 6;

/** Fourier coefficients of a string pulled `depth` sideways at `at` (0–1 along its length). */
export function pullShape(at: number, depth: number, out: Float32Array): void {
  const p = Math.min(0.97, Math.max(0.03, at));
  for (let n = 1; n <= MODES; n++) out[n - 1] = ((2 * depth) / (n * n * Math.PI * Math.PI * p * (1 - p))) * Math.sin(n * Math.PI * p);
}

/** A string that can be held and let go. `shape` holds what to draw: displacement(s) = Σ shape[n]·sin((n+1)πs). */
export class StringMotion {
  readonly shape = new Float32Array(MODES);
  private ring = new Float32Array(MODES);
  private pull = new Float32Array(MODES);
  private t = 0;
  held = false;

  /** `hz` is the speed you see, not the pitch: real strings move too fast to draw. */
  constructor(private hz: number, private decay: number) {}

  hold(at: number, depth: number) {
    this.held = true;
    pullShape(at, depth, this.pull);
  }

  /** Lets go: the string rings from exactly the shape it was held in. */
  release() {
    this.held = false;
    this.update(0);
    this.ring.set(this.shape);
    this.pull.fill(0);
    this.t = 0;
    this.update(0);
  }

  /** Advances the motion; true until it has died away to half a percent of the pull, which is less than a pixel. */
  update(dt: number): boolean {
    this.t += dt;
    if (Math.exp(-this.decay * this.t) < 0.005) this.ring.fill(0);
    for (let i = 0; i < MODES; i++) {
      const n = i + 1;
      this.shape[i] = this.ring[i] * Math.cos(2 * Math.PI * this.hz * n * this.t) * Math.exp(-this.decay * (0.6 + 0.4 * n * n) * this.t) + this.pull[i];
    }
    return this.held || this.ring.some((v) => v !== 0);
  }
}
