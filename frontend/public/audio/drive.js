/*
 * The two parts of the chain that would otherwise hold the sound back, run on
 * the audio thread. Loaded by lib/studio/audio.ts.
 *
 * The browser's WaveShaperNode oversamples with long filters that take 4 ms a
 * stage, and an amp has two; its DynamicsCompressorNode looks 6 ms ahead. You
 * can feel that when you play. The drive here oversamples as much with all-pass
 * half-band filters that take 0.08 ms, and the limiter doesn't look ahead.
 */

// Polyphase half-band pairs: 86 dB down past a narrow transition for the first doubling, 70 dB and gentler for the second.
const STEEP = [[0.051457617441190984, 0.35978656070567017, 0.6725475931034693, 0.8590884928249939, 0.9540209867860787], [0.18621906251989334, 0.529951372847964, 0.7810257527489514, 0.9141815687605308, 0.985475023014907]];
const GENTLE = [[0.07986642623635751, 0.5453536510711322], [0.28382934487410993, 0.8344118914807379]];

class AllPass {
  constructor(coefs) { this.c = coefs; this.x = new Float64Array(coefs.length); this.y = new Float64Array(coefs.length); }
  run(v) {
    const { c, x, y } = this;
    for (let i = 0; i < c.length; i++) { const o = x[i] + c[i] * (v - y[i]); x[i] = v; y[i] = o; v = o; }
    return v;
  }
}

/** One channel: up 4x, through the curve, back down. */
class Drive {
  constructor() {
    const pair = ([a, b]) => [new AllPass(a), new AllPass(b)];
    this.up1 = pair(STEEP); this.up2 = pair(GENTLE); this.down2 = pair(GENTLE); this.down1 = pair(STEEP);
  }
  half(v, curve) {
    const [a, b] = this.up2, [c, d] = this.down2;
    return 0.5 * (d.run(shape(a.run(v), curve)) + c.run(shape(b.run(v), curve)));
  }
  run(v, curve) {
    const [a, b] = this.up1, [c, d] = this.down1;
    const first = this.half(a.run(v), curve), second = this.half(b.run(v), curve);
    return 0.5 * (d.run(first) + c.run(second));
  }
}

/** Reads the transfer curve the way a WaveShaperNode does: −1…1 across it, straight lines between points, flat past the ends. */
function shape(v, curve) {
  const at = ((v + 1) / 2) * (curve.length - 1);
  if (!(at > 0)) return curve[0];
  if (at >= curve.length - 1) return curve[curve.length - 1];
  const i = at | 0;
  return curve[i] + (curve[i + 1] - curve[i]) * (at - i);
}

/** A processor with one Drive per channel. A curve posted to it replaces the last one; null retires it. */
class Shaped extends AudioWorkletProcessor {
  constructor() {
    super();
    this.curve = Float32Array.from([-1, 1]);
    this.drives = [];
    this.live = true;
    this.port.onmessage = ({ data }) => { if (data) this.curve = data; else this.live = false; };
  }
  drive(channel) { return (this.drives[channel] ??= new Drive()); }
}

registerProcessor("resoniq-drive", class extends Shaped {
  process([input], [output]) {
    for (let ch = 0; ch < input.length; ch++) {
      const drive = this.drive(ch), from = input[ch], to = output[ch];
      for (let i = 0; i < from.length; i++) to[i] = drive.run(from[i], this.curve);
    }
    return this.live;
  }
});

// The same settings the DynamicsCompressorNode had, including the lift it gives to make good what it takes off.
const THRESHOLD = -3, SLOPE = 1 - 1 / 20, MAKEUP = 1.71, CEILING = 0.965;
const DB = Math.LN10 / 20;

registerProcessor("resoniq-limit", class extends Shaped {
  constructor() {
    super();
    this.held = 0;
    this.told = 0;
    this.attack = 1 - Math.exp(-1 / (sampleRate * 0.0007));
    this.release = 1 - Math.exp(-1 / (sampleRate * 0.16));
  }
  process([input], [output]) {
    const n = output[0].length;
    for (let i = 0; i < n; i++) {
      let peak = 0;
      for (const channel of input) peak = Math.max(peak, Math.abs(channel[i]));
      const over = peak > 0.7 ? Math.log(peak) / DB - THRESHOLD : 0;
      const want = over > 0 ? -over * SLOPE : 0;
      this.held += (want - this.held) * (want < this.held ? this.attack : this.release);
      const gain = Math.exp((this.held + MAKEUP) * DB);
      // The curve is the soft ceiling; the clamp catches the last few hundredths its filters can overshoot by.
      for (let ch = 0; ch < input.length; ch++) output[ch][i] = Math.max(-CEILING, Math.min(CEILING, this.drive(ch).run(input[ch][i] * gain, this.curve)));
    }
    // Ten times a second is plenty for a meter.
    if ((this.told += n) > sampleRate / 10) { this.told = 0; this.port.postMessage(this.held); }
    return this.live;
  }
});
