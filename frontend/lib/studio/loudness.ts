/**
 * How loud a sound seems, in LUFS: ITU-R BS.1770-4, the measure broadcasters
 * and streaming services level music with. The ear's own weighting (less bass,
 * more upper mids), then the average power of the parts that count: quiet gaps
 * don't pull the number down. Pure maths, so it can be tested.
 */

type Section = [b0: number, b1: number, b2: number, a1: number, a2: number];

/** The K-weighting: a head-shaped lift above 1.7 kHz, then a low cut near 38 Hz. Worked out for any sample rate. */
function weighting(sampleRate: number): Section[] {
  const shelf = (hz: number, gainDb: number, q: number): Section => {
    const k = Math.tan((Math.PI * hz) / sampleRate), vh = 10 ** (gainDb / 20), vb = vh ** 0.4996667741545416, a0 = 1 + k / q + k * k;
    return [(vh + (vb * k) / q + k * k) / a0, (2 * (k * k - vh)) / a0, (vh - (vb * k) / q + k * k) / a0, (2 * (k * k - 1)) / a0, (1 - k / q + k * k) / a0];
  };
  const cut = (hz: number, q: number): Section => {
    const k = Math.tan((Math.PI * hz) / sampleRate), a0 = 1 + k / q + k * k;
    return [1, -2, 1, (2 * (k * k - 1)) / a0, (1 - k / q + k * k) / a0];
  };
  return [shelf(1681.974450955533, 3.999843853973347, 0.7071752369554196), cut(38.13547087602444, 0.5003270373238773)];
}

const lufs = (power: number) => (power > 0 ? -0.691 + 10 * Math.log10(power) : -Infinity);

/** Integrated loudness (LUFS; −Infinity for silence) and sample peak (dBFS) of a sound, one array per channel. */
export function measureLoudness(channels: Float32Array[], sampleRate: number): { lufs: number; peakDb: number } {
  const hop = Math.round(sampleRate * 0.1);
  const hops = Math.floor(channels[0].length / hop);
  const power = new Float64Array(hops);
  let peak = 0;
  for (const ch of channels) {
    const [s, c] = weighting(sampleRate);
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0, z1 = 0, z2 = 0;
    for (let h = 0, i = 0; h < hops; h++) {
      let sum = 0;
      for (const end = i + hop; i < end; i++) {
        const x = ch[i];
        if (x > peak) peak = x; else if (-x > peak) peak = -x;
        const y = s[0] * x + s[1] * x1 + s[2] * x2 - s[3] * y1 - s[4] * y2;
        const z = c[0] * y + c[1] * y1 + c[2] * y2 - c[3] * z1 - c[4] * z2;
        x2 = x1; x1 = x; y2 = y1; y1 = y; z2 = z1; z1 = z;
        sum += z * z;
      }
      power[h] += sum / hop;
    }
  }
  // 400 ms blocks, a new one every 100 ms.
  const blocks: number[] = [];
  for (let h = 0; h + 4 <= hops; h++) blocks.push((power[h] + power[h + 1] + power[h + 2] + power[h + 3]) / 4);
  const mean = (floor: number) => {
    const kept = blocks.filter((p) => lufs(p) > floor);
    return lufs(kept.reduce((a, b) => a + b, 0) / kept.length);
  };
  const ungated = mean(-70);
  return { lufs: Number.isFinite(ungated) ? mean(ungated - 10) : -Infinity, peakDb: peak > 0 ? 20 * Math.log10(peak) : -Infinity };
}

/**
 * A few seconds that stand for a whole recording: one-second pieces spread
 * over the parts with playing in them. Null if there's under two seconds of
 * playing to go on. Enough to judge a sound's loudness by to about half a dB,
 * in a fraction of the time.
 */
export function excerpt(data: Float32Array, sampleRate: number, seconds = 4): Float32Array<ArrayBuffer> | null {
  const starts = Array.from({ length: Math.floor(data.length / sampleRate) }, (_, i) => i * sampleRate);
  const power = starts.map((s) => { let sum = 0; for (let i = s; i < s + sampleRate; i++) sum += data[i] * data[i]; return sum / sampleRate; });
  // Within 15 dB of the loudest second, and not just an interface's own noise (−55 dBFS).
  const floor = Math.max(Math.max(0, ...power) / 31.6, 3.2e-6);
  const playing = starts.filter((_, i) => power[i] > floor);
  if (playing.length < 2) return null;
  const n = Math.min(seconds, playing.length);
  const out = new Float32Array(n * sampleRate);
  const fade = Math.round(sampleRate * 0.005);
  for (let k = 0; k < n; k++) {
    const from = playing[Math.floor(((k + 0.5) * playing.length) / n)];
    for (let i = 0; i < sampleRate; i++) out[k * sampleRate + i] = data[from + i] * Math.min(1, i / fade, (sampleRate - i) / fade);
  }
  return out;
}
