/*
 * The parts of the chain that have to run on the audio thread. Loaded by
 * lib/studio/audio.ts, which names this file with a hash of its contents
 * (WORKLETS in lib/studio/rig.ts; a test keeps the two in step).
 *
 * The browser's WaveShaperNode oversamples with long filters that take 4 ms a
 * stage, and an amp has two; its DynamicsCompressorNode looks 6 ms ahead. You
 * can feel that when you play. The drive here oversamples as much with all-pass
 * half-band filters that take 0.08 ms, and the limiter doesn't look ahead. The
 * gate has to hear every sample: on a page timer it opened late, or not at all
 * while the page was busy.
 */

/** A number, or silence. One NaN would live in a filter's memory for good. The offset is 360 dB down: it keeps dying tails out of the very small numbers some processors are slow at. */
const sane = (v) => (v - v === 0 ? v + 1e-18 : 0);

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
  half(v, shaped) {
    const [a, b] = this.up2, [c, d] = this.down2;
    return 0.5 * (d.run(shaped.at(a.run(v))) + c.run(shaped.at(b.run(v))));
  }
  run(v, shaped) {
    const [a, b] = this.up1, [c, d] = this.down1;
    const first = this.half(a.run(v), shaped), second = this.half(b.run(v), shaped);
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

const TURN_SECONDS = 0.012;

/** A processor with one Drive per channel. A curve posted to it takes over from the last one across a few milliseconds, so a turning knob doesn't click; null retires it. */
class Shaped extends AudioWorkletProcessor {
  constructor(options) {
    super();
    this.curve = options?.processorOptions?.curve ?? Float32Array.from([-1, 1]);
    this.leaving = null;
    this.mix = 1;
    this.drives = [];
    this.live = true;
    this.port.onmessage = ({ data }) => { if (data) this.turn(data); else this.live = false; };
    this.port.postMessage("ready");
  }
  turn(curve) {
    // Turned again on the way: carry on from wherever it had got to.
    const { leaving, mix } = this, from = leaving ? this.curve.map((v, i) => v * mix + leaving[i] * (1 - mix)) : this.curve;
    this.leaving = from.length === curve.length ? from : null;
    this.mix = this.leaving ? 0 : 1;
    this.curve = curve;
  }
  at(v) {
    const y = shape(v, this.curve);
    return this.leaving ? y * this.mix + shape(v, this.leaving) * (1 - this.mix) : y;
  }
  /** One sample further towards the new curve. */
  step() { if (this.leaving && (this.mix += 1 / (sampleRate * TURN_SECONDS)) >= 1) { this.mix = 1; this.leaving = null; } }
  drive(channel) { return (this.drives[channel] ??= new Drive()); }
  /** A filter before this one has lost its way, and stays lost. Tells the page, once, so it can swap in a fresh rig. */
  check(input) {
    const broken = input.some((channel) => channel.some((v) => v - v !== 0));
    if (broken && !this.broken) this.port.postMessage("broken");
    this.broken = broken;
  }
}

registerProcessor("resoniq-drive", class extends Shaped {
  process([input], [output]) {
    this.check(input);
    for (let i = 0; i < output[0].length; i++) {
      // With nothing connected the input is empty, but the stage still rests where its curve does: falling to zero would thump.
      for (let ch = 0; ch < output.length; ch++) output[ch][i] = this.drive(ch).run(input[ch] ? sane(input[ch][i]) : 1e-18, this);
      this.step();
    }
    return this.live;
  }
});

/**
 * A noise gate: shut while the level over the last `window` samples is under
 * the threshold, with 4 dB of hysteresis so it doesn't chatter. Tells the page
 * when it opens and shuts.
 */
registerProcessor("resoniq-gate", class extends AudioWorkletProcessor {
  constructor({ processorOptions: o }) {
    super();
    this.ring = new Float64Array(o.window);
    this.at = 0;
    this.sum = 0;
    this.full = false;
    this.open = this.told = true;
    this.gain = 1;
    this.live = true;
    this.attack = 1 - Math.exp(-1 / (sampleRate * 0.001));
    this.set(o);
    this.port.onmessage = ({ data }) => { if (data) this.set(data); else this.live = false; };
    this.port.postMessage("ready");
  }
  set({ on, threshold, release }) {
    this.on = on;
    this.opens = 10 ** (threshold / 10) * this.ring.length;
    this.shuts = this.opens * 10 ** -0.4;
    this.release = 1 - Math.exp(-1 / (sampleRate * release));
  }
  process([input], [output]) {
    const { ring } = this;
    for (let i = 0; i < output[0].length; i++) {
      let v = 0;
      for (const channel of input) v += sane(channel[i]) / input.length;
      this.sum += v * v - ring[this.at];
      ring[this.at] = v * v;
      // Adding and taking away for hours lets rounding pile up: count afresh each time round.
      if (++this.at === ring.length) { this.at = 0; this.full = true; this.sum = 0; for (const e of ring) this.sum += e; }
      this.open = !this.on || !this.full || this.sum > (this.open ? this.shuts : this.opens);
      this.gain += ((this.open ? 1 : 0) - this.gain) * (this.open ? this.attack : this.release);
      for (let ch = 0; ch < output.length; ch++) output[ch][i] = input[ch] ? sane(input[ch][i]) * this.gain : 0;
    }
    if (this.open !== this.told) this.port.postMessage((this.told = this.open));
    return this.live;
  }
});

/**
 * Listens to what's being played and passes nothing on. Ten times a second it
 * says how loud that was and whether the interface clipped (three samples in a
 * row at full scale); asked, it hands over the last few seconds, so levels can
 * be matched on your own playing. Those seconds never leave the page.
 */
registerProcessor("resoniq-ear", class extends AudioWorkletProcessor {
  constructor({ processorOptions: { seconds } }) {
    super();
    this.ring = new Float32Array(Math.round(seconds * sampleRate));
    this.at = 0;
    this.clear();
    this.run = 0;
    this.port.onmessage = () => {
      const kept = new Float32Array(this.ring.length);
      kept.set(this.ring.subarray(this.at));
      kept.set(this.ring.subarray(0, this.at), this.ring.length - this.at);
      this.port.postMessage({ kept }, [kept.buffer]);
    };
  }
  clear() { this.sum = 0; this.count = 0; this.clipped = false; }
  process([input]) {
    const n = input[0]?.length ?? 128;
    for (let i = 0; i < n; i++) {
      let v = 0, top = 0;
      for (const channel of input) { v += sane(channel[i]) / input.length; top = Math.max(top, Math.abs(channel[i])); }
      this.run = top >= 0.999 ? this.run + 1 : 0;
      if (this.run === 3) this.clipped = true;
      this.sum += v * v;
      this.ring[this.at] = v;
      if (++this.at === this.ring.length) this.at = 0;
    }
    if ((this.count += n) >= sampleRate / 10) {
      this.port.postMessage({ rms: 10 * Math.log10(this.sum / this.count + 1e-10), clipped: this.clipped });
      this.clear();
    }
    return true;
  }
});

// The same settings the DynamicsCompressorNode had, including the lift it gives to make good what it takes off.
const THRESHOLD = -3, SLOPE = 1 - 1 / 20, MAKEUP = 1.71, CEILING = 0.965;
const DB = Math.LN10 / 20;

registerProcessor("resoniq-limit", class extends Shaped {
  constructor(options) {
    super(options);
    this.held = 0;
    this.told = 0;
    this.attack = 1 - Math.exp(-1 / (sampleRate * 0.0007));
    this.release = 1 - Math.exp(-1 / (sampleRate * 0.16));
  }
  process([input], [output]) {
    const n = output[0].length;
    this.check(input);
    for (let i = 0; i < n; i++) {
      let peak = 0;
      for (const channel of input) peak = Math.max(peak, Math.abs(sane(channel[i])));
      const over = peak > 0.7 ? Math.log(peak) / DB - THRESHOLD : 0;
      const want = over > 0 ? -over * SLOPE : 0;
      this.held += (want - this.held) * (want < this.held ? this.attack : this.release);
      const gain = Math.exp((this.held + MAKEUP) * DB);
      // The curve is the soft ceiling; the clamp catches the last few hundredths its filters can overshoot by.
      for (let ch = 0; ch < input.length; ch++) output[ch][i] = Math.max(-CEILING, Math.min(CEILING, this.drive(ch).run(sane(input[ch][i]) * gain, this)));
    }
    // Ten times a second is plenty for a meter.
    if ((this.told += n) > sampleRate / 10) { this.told = 0; this.port.postMessage(this.held); }
    return this.live;
  }
});
