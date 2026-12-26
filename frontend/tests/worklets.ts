import { readFileSync } from "node:fs";

export const SR = 48000;
export const WORKLET_SOURCE = readFileSync(new URL("../public/audio/drive.js", import.meta.url), "utf8");

type Processor = { port: { onmessage: (e: { data: unknown }) => void }; process(i: Float32Array[][], o: Float32Array[][]): boolean };

/** Runs one of the audio-thread processors outside a browser, block by block. */
export function processor(name: string, processorOptions?: object) {
  const made: Record<string, new (o: object) => Processor> = {};
  const said: unknown[] = [];
  new Function("AudioWorkletProcessor", "registerProcessor", "sampleRate", WORKLET_SOURCE)(
    class { port = { postMessage: (m: unknown) => void said.push(m) }; },
    (n: string, C: new (o: object) => Processor) => { made[n] = C; },
    SR,
  );
  const p = new made[name]({ processorOptions });
  return {
    said,
    send: (data: unknown) => p.port.onmessage({ data }),
    /** `at(i)` runs before the block starting at sample i. */
    run(x: Float32Array, at?: (i: number) => void) {
      const out = new Float32Array(x.length);
      for (let i = 0; i + 128 <= x.length; i += 128) { at?.(i); p.process([[x.subarray(i, i + 128)]], [[out.subarray(i, i + 128)]]); }
      return out;
    },
    /** With nothing connected, a browser passes no channels at all. */
    idle(blocks = 1) {
      const out = new Float32Array(128 * blocks);
      let alive = true;
      for (let i = 0; i < blocks; i++) alive = p.process([[]], [[out.subarray(i * 128, i * 128 + 128)]]);
      return { out, alive };
    },
  };
}

export const sine = (hz: number, amp: number, n = 9600) => Float32Array.from({ length: n }, (_, i) => amp * Math.sin((2 * Math.PI * hz * i) / SR));
export const loudest = (x: Float32Array) => x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
