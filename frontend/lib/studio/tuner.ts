/** What a tuner needs from the last few hundredths of a second of a guitar. No browser imports, so it can be tested. */

const NOTES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];

/** The nearest note to a frequency, and how far off it is (cents; negative is flat). */
export function nearestNote(hz: number, a4 = 440): { name: string; octave: number; cents: number } {
  const midi = 69 + 12 * Math.log2(hz / a4);
  const n = Math.round(midi);
  return { name: NOTES[((n % 12) + 12) % 12], octave: Math.floor(n / 12) - 1, cents: Math.round((midi - n) * 100) };
}

const DECIMATE = 4;
const LOWEST = 27; // Below a five-string bass's low B.
const HIGHEST = 1400;

/** How alike a signal is to itself `lag` samples later: 1 is a perfect repeat. */
function likeness(x: Float32Array, lag: number) {
  let same = 0, energy = 0;
  for (let i = 0; i + lag < x.length; i++) { same += x[i] * x[i + lag]; energy += x[i] * x[i] + x[i + lag] * x[i + lag]; }
  return energy > 0 ? (2 * same) / energy : 0;
}

/**
 * The pitch of one ringing string, or null for silence, noise and chords.
 * The first lag where the signal nearly repeats is its period (McLeod's
 * method); found on a coarse copy, then measured again at full rate.
 */
export function detectPitch(block: Float32Array, sampleRate: number): number | null {
  let sum = 0;
  for (const v of block) sum += v * v;
  if (Math.sqrt(sum / block.length) < 0.0015) return null;
  const coarse = new Float32Array(Math.floor(block.length / DECIMATE));
  for (let i = 0; i < coarse.length; i++) for (let k = 0; k < DECIMATE; k++) coarse[i] += block[i * DECIMATE + k] / DECIMATE;
  const rate = sampleRate / DECIMATE;
  const last = Math.min(Math.ceil(rate / LOWEST), coarse.length >> 1);
  const curve = Array.from({ length: last + 1 }, (_, lag) => (lag < rate / HIGHEST - 1 ? 0 : likeness(coarse, lag)));
  // Each hump after the curve first dips below zero is a candidate; the first one nearly as tall as the tallest is one period.
  const peaks: number[] = [];
  let lag = Math.floor(rate / HIGHEST);
  while (lag < last && curve[lag] > 0) lag++;
  for (; lag < last; lag++) if (curve[lag] > 0 && curve[lag] >= curve[lag - 1] && curve[lag] > curve[lag + 1]) peaks.push(lag);
  const tallest = Math.max(0, ...peaks.map((p) => curve[p]));
  if (tallest < 0.85) return null;
  const first = peaks.find((p) => curve[p] >= tallest * 0.93)!;
  let best = first * DECIMATE, top = -1;
  for (let l = (first - 1) * DECIMATE; l <= (first + 1) * DECIMATE; l++) { const v = likeness(block, l); if (v > top) { top = v; best = l; } }
  // Between samples: the peak of a parabola through the best three.
  const a = likeness(block, best - 1), c = likeness(block, best + 1);
  const bend = a - 2 * top + c;
  return sampleRate / (best + (bend < 0 ? (a - c) / (2 * bend) : 0));
}
