import { createServer, type Server } from "node:http";
import { readFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { resolve } from "node:path";
// Comes with tsx, which the project's scripts run on.
import { buildSync } from "esbuild";
import { expect, test } from "@playwright/test";
import fingerprints from "./fingerprints.json";

declare const bench: typeof import("./bench");

const root = resolve(__dirname, "../..");
let server: Server;

test.beforeAll(async () => {
  const { outputFiles } = buildSync({ entryPoints: [`${root}/tests/audio/bench.ts`], bundle: true, write: false, format: "iife", globalName: "bench", target: "es2022", alias: { "@": root } });
  // Audio worklets only load on a secure origin, which localhost counts as.
  server = createServer((req, res) => {
    const path = req.url!.split("?")[0];
    if (path === "/audio/drive.js") return res.writeHead(200, { "content-type": "text/javascript" }).end(readFileSync(`${root}/public/audio/drive.js`));
    if (path === "/bench.js") return res.writeHead(200, { "content-type": "text/javascript" }).end(outputFiles[0].text);
    res.writeHead(200, { "content-type": "text/html" }).end("<!doctype html><title>Audio</title><script src=/bench.js></script>");
  });
  await new Promise<void>((ok) => server.listen(0, ok));
});
test.afterAll(() => { server.close(); });
test.beforeEach(async ({ page }) => {
  // Everything is measured before the speakers, so nobody has to hear it.
  await page.addInitScript(() => {
    const { connect } = AudioNode.prototype as unknown as { connect: (this: AudioNode, to: AudioNode | AudioParam, ...rest: number[]) => AudioNode };
    AudioNode.prototype.connect = function (this: AudioNode, to: AudioNode | AudioParam, ...rest: number[]) {
      if (!(to instanceof AudioDestinationNode) || !(this.context instanceof AudioContext)) return connect.call(this, to, ...rest);
      const off = this.context.createGain();
      off.gain.value = 0;
      connect.call(off, to);
      return connect.call(this, off, ...rest);
    } as typeof AudioNode.prototype.connect;
  });
  await page.goto(`http://localhost:${(server.address() as AddressInfo).port}/`);
  // Browsers only let a page make sound once someone has used it.
  await page.mouse.click(10, 10);
});

test("every factory sound comes in as loud as the last, with its dynamics left alone", async ({ page }) => {
  const [on, soft, off] = await Promise.all([page.evaluate(() => bench.levels(true)), page.evaluate(() => bench.levels(true, 0.3)), page.evaluate(() => bench.levels(false))]);
  const spread = (rows: typeof on) => Math.max(...rows.map((r) => r.lufs)) - Math.min(...rows.map((r) => r.lufs));
  expect(spread(on)).toBeLessThan(2);
  expect(spread(soft)).toBeLessThan(2);
  // As they were saved, they aren't: this is what switching used to sound like.
  expect(spread(off)).toBeGreaterThan(12);
  const punch = (r: (typeof on)[number]) => r.peakDb - r.lufs;
  on.forEach((r, i) => {
    expect(r.peakDb, `${r.id} stays under full scale`).toBeLessThan(-0.2);
    expect(punch(r), `${r.id} is no flatter than at the level it was saved`).toBeGreaterThan(punch(off[i]) - 0.3);
  });
});

test("each amp, pedal and factory sound still sounds the way it did", async ({ page, browserName }) => {
  // Firefox's own compressor is about 4 dB quieter and a little darker, and its short feedback delays differ; the rest of the chain is the same maths everywhere.
  const own = (id: string) => browserName === "firefox" && page.evaluate((id) => bench.sounds[id].effects.some((e) => e.type === "compressor" || e.type === "flanger"), id);
  const wrong: string[] = [];
  for (const [id, was] of Object.entries(fingerprints as Record<string, number[]>)) {
    const is = await page.evaluate((id) => bench.fingerprint(id), id), top = Math.max(...was);
    const loose = await own(id), level = loose ? was.reduce((sum, v, i) => sum + is[i] - v, 0) / was.length : 0;
    const worst = Math.max(...was.map((v, i) => (v > top - 40 ? Math.abs(v + level - is[i]) : 0)));
    if (worst > (loose ? 4 : 1) || Math.abs(level) > 5) wrong.push(`${id}: ${worst.toFixed(1)} dB out`);
  }
  expect(wrong).toEqual([]);
});

test("no change made while playing clicks or drops out", async ({ page }) => {
  for (const { name, click, hole } of await page.evaluate(() => bench.changes())) {
    expect.soft(click, `${name}: click over the note, dB`).toBeLessThan(6);
    expect.soft(hole, `${name}: deepest dip, dB`).toBeGreaterThan(-9);
  }
});

test("a busy page doesn't make a fade start late, or keep it waiting", async ({ page }) => {
  const { worst, early } = await page.evaluate(() => bench.lateness());
  for (const when of ["idle", "before", "during"] as const) {
    expect.soft(worst[when], `${when}: ms past its start`).toBeLessThanOrEqual(0);
    expect.soft(early[when], `${when}: ms ahead`).toBeGreaterThan(-60);
  }
});

test("stepping through sounds quickly lands on the last one and leaves nothing behind", async ({ page }) => {
  const r = await page.evaluate(async () => {
    const { engine, heard, state } = await bench.withMic();
    const all = Object.values(bench.factory);
    await engine.apply(all[0], true);
    await engine.play();
    for (let i = 0; i < 30; i++) { void engine.apply(all[i % all.length], true); await bench.sleep(50); }
    await engine.apply(all[2], true);
    const result = { right: engine["rig"]!.patch === all[2], ringing: engine["leaving"].length, level: await heard(300), troubles: state.troubles };
    void engine.dispose();
    return result;
  });
  expect(r).toMatchObject({ right: true, troubles: [] });
  expect(r.ringing).toBeLessThan(3);
  expect(r.level).toBeGreaterThan(-35);
});

test("undo goes back to the level a sound was heard at, and turning a knob is as loud as the knob makes it", async ({ page }) => {
  const r = await page.evaluate(async () => {
    const { engine } = await bench.withMic();
    const a = bench.factory["foundry-djent"], louder = { ...a, output: a.output + 3 };
    await engine.apply(a, true);
    await engine.play();
    const first = engine.matchDb;
    await engine.apply(louder);
    const turned = engine.matchDb;
    await engine.apply(bench.factory["lumen-glass"], true);
    await engine.apply(a);
    const undone = engine.matchDb;
    engine.setMatching(false);
    const off = engine.matchDb;
    void engine.dispose();
    return { first, turned, undone, off };
  });
  expect(r.first).toBeLessThan(-10);
  expect(r).toMatchObject({ turned: r.first, undone: r.first, off: 0 });
});

test("a filter that breaks is replaced while it plays", async ({ page }) => {
  const r = await page.evaluate(async () => {
    const { engine, ctx, heard } = await bench.withMic();
    await engine.apply(bench.factory["halcyon-crunch"], true);
    await engine.play();
    const before = await heard(400), rig = engine["rig"]!;
    const bad = ctx.createBufferSource();
    bad.buffer = bench.buffer(ctx, new Float32Array(256).fill(NaN));
    // Past the gate, which wouldn't let it through.
    bad.connect(rig["amp"].bright);
    bad.start();
    await bench.sleep(300);
    const after = await heard(500);
    void engine.dispose();
    return { before, after, replaced: engine["rig"] !== rig };
  });
  expect(r.replaced).toBe(true);
  expect(Math.abs(r.after - r.before)).toBeLessThan(4);
});

test("the audio thread rests after Stop and wakes on Play", async ({ page }) => {
  const r = await page.evaluate(async () => {
    const { engine, ctx, heard, state } = await bench.withMic();
    await engine.apply(bench.factory["halcyon-crunch"], true);
    await engine.play();
    engine.stopSource();
    await bench.sleep(8600);
    const resting = ctx.state;
    await engine.play();
    const level = await heard(500);
    void engine.dispose();
    return { resting, level, troubles: state.troubles };
  });
  expect(r).toMatchObject({ resting: "suspended", troubles: [] });
  expect(r.level).toBeGreaterThan(-35);
});

test.describe("live input", () => {
  test("a permission prompt answered too late doesn't leave the mic open", async ({ page }) => {
    const r = await page.evaluate(async () => {
      const { engine, state } = await bench.withMic();
      await engine.apply(bench.defaultPatch("prism"), true);
      state.delay = 200;
      const seen: unknown[] = [];
      for (const meanwhile of [() => engine.stopSource(), () => engine.play(), () => engine.dispose()]) {
        const listening = engine.listen();
        await bench.sleep(50);
        void meanwhile();
        seen.push(await listening, state.track!.readyState);
      }
      return seen;
    });
    expect(r).toEqual([false, "ended", false, "ended", false, "ended"]);
  });

  test("says when the interface is unplugged, and lets go of it", async ({ page }) => {
    const r = await page.evaluate(async () => {
      const { engine, state } = await bench.withMic();
      await engine.apply(bench.defaultPatch("prism"), true);
      const on = await engine.listen(), channels = engine.liveInput!.channels;
      engine["source"]!.stream!.getAudioTracks()[0].dispatchEvent(new Event("ended"));
      engine.stopSource();
      await bench.sleep(100);
      const result = { on, channels, troubles: state.troubles, track: state.track!.readyState, live: engine.liveInput };
      void engine.dispose();
      return result;
    });
    expect(r).toEqual({ on: true, channels: expect.any(Number), troubles: ["unplugged"], track: "ended", live: null });
  });

  test("notices when the smallest buffer is too small for this computer, not the odd hiccup", async ({ page }) => {
    const r = await page.evaluate(async () => {
      let missed = 0;
      // Only Chrome counts its dropouts; without that, the engine never asks for the smallest buffer.
      Object.defineProperty(AudioContext.prototype, "playbackStats", { configurable: true, get: () => ({ underrunEvents: missed }) });
      const engine = await bench.StudioAudio.create(true), troubles: string[] = [];
      engine.ontrouble = (what) => { troubles.push(what); };
      await engine.apply(bench.defaultPatch("prism"), true);
      await engine.play();
      missed += 5;
      await bench.sleep(4000);
      const hiccup = [...troubles];
      const falling = setInterval(() => { missed += 4; }, 300);
      await bench.sleep(4500);
      clearInterval(falling);
      void engine.dispose();
      return { hiccup, after: troubles };
    });
    expect(r).toEqual({ hiccup: [], after: ["dropouts"] });
  });

  test("ends a howl through the speakers, and never mistakes a held chord for one", async ({ page }) => {
    const r = await page.evaluate(async () => {
      const howl = async () => {
        const { engine, ctx, mic, state, loop } = await bench.withMic();
        await engine.apply(bench.defaultPatch("basalt"), true);
        // A small room: the speakers reach the mic 20 ms later, coloured and quieter.
        const room = new BiquadFilterNode(ctx, { type: "bandpass", frequency: 900, Q: 0.5 });
        engine["mute"].connect(new DelayNode(ctx, { delayTime: 0.02 })).connect(room).connect(new GainNode(ctx, { gain: 0.6 })).connect(mic);
        loop(Float32Array.from({ length: bench.SR }, () => (Math.random() - 0.5) * 0.002)).connect(mic);
        await engine.listen();
        for (let i = 0; i < 160 && !state.troubles.length; i++) await bench.sleep(50);
        void engine.dispose();
        return state.troubles;
      };
      const chord = async () => {
        const { engine, mic, state, loop } = await bench.withMic();
        await engine.apply(bench.defaultPatch("basalt"), true);
        const at = (i: number, hz: number) => Math.sin((2 * Math.PI * hz * i) / bench.SR);
        loop(Float32Array.from({ length: bench.SR }, (_, i) => 0.12 * Math.tanh(6 * (at(i, 110) + at(i, 165))))).connect(mic);
        await engine.listen();
        await bench.sleep(6000);
        void engine.dispose();
        return state.troubles;
      };
      return { howl: await howl(), chord: await chord() };
    });
    expect(r).toEqual({ howl: ["feedback"], chord: [] });
  });
});
