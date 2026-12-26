"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { StudioStore } from "@/lib/stores/studio-store";
import type { StudioAudio, Trouble } from "@/lib/studio/audio";
import { canHurry, inputProblem } from "@/lib/studio/input";

const MAX_IR_BYTES = 5 * 1024 * 1024;
const MAX_IR_SECONDS = 2;
// Decoded audio takes about ten times an MP3's size in memory; past this a phone runs out.
const MAX_FILE_BYTES = 60 * 1024 * 1024;

export type SourceKind = "demo" | "file" | "live";
type LiveInput = NonNullable<StudioAudio["liveInput"]>;
export type AudioStatus = { state: "off" | "starting" | "playing" | "error"; source: SourceKind | null; message: string | null; latencyMs: number | null; live: LiveInput | null };

const TROUBLE: Record<Exclude<Trouble, "dropouts">, string> = {
  unplugged: "Your audio input was disconnected. Plug it back in, or pick another, then press Play live.",
  feedback: "Stopped: the input could hear your speakers and was starting to howl. Put headphones on, then press Play live.",
  paused: "Your device paused the sound. Press Play to carry on.",
  stalled: "The sound stopped and couldn't be restarted. Press Play to try again.",
};

const engineModule = () => import("@/lib/studio/audio");

/**
 * Owns the audio engine for one studio: created on the first Play (browsers
 * need a gesture), kept in step with the store, torn down on unmount.
 * `matching`: whether sounds are brought to the same loudness.
 */
export function useStudioAudio(store: StudioStore, matching = true) {
  const engine = useRef<StudioAudio | null>(null);
  const building = useRef<Promise<StudioAudio> | null>(null);
  const notes = useRef(new Map<number, AudioBuffer>());
  const file = useRef<{ file: File; buffer: AudioBuffer } | null>(null);
  const ir = useRef<AudioBuffer | null>(null);
  const match = useRef(matching);
  /** The engine in use was built with the smallest buffer, and whether that has proved too small here. */
  const quick = useRef(false);
  const slow = useRef(false);
  const sink = useRef("");
  const [output, setOutputState] = useState("");
  /** Goes up with every start and stop, so a slow start that's been overtaken leaves the status alone. */
  const press = useRef(0);
  const [status, setStatus] = useState<AudioStatus>({ state: "off", source: null, message: null, latencyMs: null, live: null });
  const [impulse, setImpulse] = useState<{ name: string; seconds: number } | null>(null);

  const drop = useCallback(() => {
    // It may still be starting up.
    void building.current?.then((e) => e.dispose()).catch(() => {});
    building.current = engine.current = null;
  }, []);

  useEffect(() => {
    const unsub = store.subscribe((s, prev) => {
      if (s.patch !== prev.patch) void engine.current?.apply(s.patch, s.sound !== prev.sound || s.patch.amp.model !== prev.patch.amp.model);
    });
    const presses = press;
    return () => {
      unsub();
      presses.current++;
      drop();
    };
  }, [store, drop]);

  useEffect(() => {
    if (match.current === matching) return;
    match.current = matching;
    engine.current?.setMatching(matching);
  }, [matching]);

  const ensure = useCallback((live = false) => {
    // Playing live, every millisecond counts; listening, a bigger buffer is safer.
    const hurry = live && !slow.current && canHurry();
    if (building.current && (hurry ? !quick.current : slow.current && quick.current)) drop();
    if (!building.current) quick.current = hurry;
    building.current ??= engineModule().then(({ StudioAudio }) => StudioAudio.create(hurry)).then(
      async (e) => {
        engine.current = e;
        e.setMatching(match.current);
        // It may have been unplugged since.
        if (sink.current) await e.setOutput(sink.current).catch(() => { sink.current = ""; setOutputState(""); });
        if (ir.current) void e.setImpulse(ir.current);
        await e.apply(store.getState().patch, true);
        return e;
      },
    ).catch((err) => {
      // Let the next press try again.
      building.current = engine.current = null;
      throw err;
    });
    return building.current;
  }, [store, drop]);

  const start = useCallback(
    async (source: SourceKind, chosen?: File, deviceId?: string) => {
      const mine = ++press.current;
      setStatus({ state: "starting", source, message: null, latencyMs: null, live: null });
      let restarted = -Infinity;
      const go = async () => {
        const e = await ensure(source === "live");
        if (mine !== press.current) return;
        e.ontrouble = (what) => {
          // An audio thread that has gone quiet doesn't come back: build a new one and pick up where it was, once.
          if (what === "stalled" && performance.now() - restarted > 30_000) {
            restarted = performance.now();
            drop();
            return void go().catch(fail);
          }
          if (what === "dropouts") {
            // Carry on with the usual buffer, from here on.
            slow.current = true;
            return void go().catch(fail);
          }
          press.current++;
          engine.current?.stopSource();
          setStatus({ state: what === "paused" ? "off" : "error", source, message: TROUBLE[what], latencyMs: null, live: null });
        };
        let on: boolean;
        if (source === "live") on = await e.listen(deviceId);
        else if (source === "file" && chosen) {
          if (file.current?.file !== chosen || file.current.buffer.sampleRate !== e.ctx.sampleRate) {
            const { tidy } = await engineModule();
            file.current = { file: chosen, buffer: tidy(await e.ctx.decodeAudioData(await chosen.arrayBuffer())) };
          }
          if (mine !== press.current) return;
          on = await e.play(file.current.buffer);
        } else on = await e.play();
        if (on && mine === press.current) setStatus({ state: "playing", source, message: null, latencyMs: e.latencyMs, live: e.liveInput });
      };
      const fail = (err: unknown) => {
        if (mine !== press.current) return;
        const name = err instanceof Error ? err.name : "";
        const message = inputProblem(err)
          ?? (name === "TooLarge" ? "That file is over 60 MB. Try a shorter clip, or an MP3 of it."
          : name === "EncodingError" ? "That file couldn't be decoded. Try an MP3, WAV or FLAC."
          : "Audio couldn't start in this browser.");
        setStatus({ state: "error", source, message, latencyMs: null, live: null });
      };
      try {
        if (chosen && chosen.size > MAX_FILE_BYTES) throw Object.assign(new Error(), { name: "TooLarge" });
        await go();
      } catch (err) {
        fail(err);
      }
    },
    [ensure, drop],
  );

  /** Plucks one string through the rig, on top of whatever is playing. `voice` is which string. */
  const strike = useCallback(
    async (hz: number, velocity: number, voice: number) => {
      const e = await ensure();
      let note = notes.current.get(hz);
      if (!note) {
        const { pluckedString } = await import("@/lib/studio/strings");
        const data = pluckedString(e.ctx.sampleRate, hz);
        note = e.ctx.createBuffer(1, data.length, e.ctx.sampleRate);
        note.copyToChannel(data, 0);
        notes.current.set(hz, note);
      }
      await e.strike(note, velocity, voice);
    },
    [ensure],
  );

  /** Phones only let sound start when a finger lifts, so a page that plays on touch calls this then. */
  const wake = useCallback(() => void engine.current?.ctx.resume(), []);
  /** Gets the engine and the opening sound ready ahead of the first press, so Play answers at once. Makes no sound and asks for nothing. */
  const warm = useCallback(() => void engineModule().then((m) => m.warm(store.getState().patch)).catch(() => {}), [store]);

  const stop = useCallback(() => {
    press.current++;
    engine.current?.stopSource();
    setStatus((s) => ({ ...s, state: "off", message: null, live: null }));
  }, []);

  // The browser only knows the real delay once sound has been running for a moment, and it changes with the output.
  const { state, source: from } = status;
  useEffect(() => {
    if (state !== "playing" || from !== "live") return;
    const timer = setInterval(() => {
      const now = engine.current?.latencyMs;
      setStatus((s) => (now === undefined || s.latencyMs === null || Math.abs(now - s.latencyMs) < 3 ? s : { ...s, latencyMs: now }));
    }, 1000);
    return () => clearInterval(timer);
  }, [state, from]);

  /** Where the sound comes out; "" is the computer's default. */
  const setOutput = useCallback((id: string) => {
    const before = sink.current;
    sink.current = id;
    setOutputState(id);
    void engine.current?.setOutput(id).catch(() => { sink.current = before; setOutputState(before); });
  }, []);

  /** A cabinet IR from a WAV on this device. Kept for this session only; nothing is uploaded. */
  const loadImpulse = useCallback(
    async (chosen: File) => {
      if (chosen.size > MAX_IR_BYTES) throw new Error("That impulse response is over 5 MB; cabinet IRs are usually under 1 MB.");
      const e = await ensure();
      let buffer: AudioBuffer;
      try {
        buffer = await e.ctx.decodeAudioData(await chosen.arrayBuffer());
      } catch {
        throw new Error("That file couldn't be decoded. Cabinet IRs are usually WAV files.");
      }
      if (buffer.duration > MAX_IR_SECONDS) throw new Error("That's longer than a cabinet IR (over 2 seconds); try a reverb pedal for rooms.");
      ir.current = buffer;
      void e.setImpulse(buffer);
      setImpulse({ name: chosen.name, seconds: buffer.duration });
    },
    [ensure],
  );
  const clearImpulse = useCallback(() => {
    ir.current = null;
    void engine.current?.setImpulse(null);
    setImpulse(null);
  }, []);

  /** Levels in and out, the gate and the limiter, right now. Null until there's an engine. */
  const levels = useCallback(() => engine.current?.levels() ?? null, []);
  const readInput = useCallback(() => engine.current?.levels().input ?? { rms: -100, peak: -100 }, []);
  const readOutput = useCallback(() => engine.current?.levels().output ?? { rms: -100, peak: -100 }, []);
  /** What loudness matching is adding or taking off, dB. */
  const matchDb = useCallback(() => engine.current?.matchDb ?? 0, []);
  /** Fills `out` with the output's spectrum (dB per bin) and returns the bin width in Hz, or 0 with nothing to show. */
  const spectrum = useCallback((out: Float32Array<ArrayBuffer>) => {
    engine.current?.spectrum(out);
    return engine.current ? engine.current.ctx.sampleRate / 4096 : 0;
  }, []);
  const pitch = useCallback(() => engine.current?.pitch() ?? null, []);
  const silence = useCallback((on: boolean) => engine.current?.silence(on), []);
  const pickSide = useCallback((side: number | null) => engine.current?.pickSide(side), []);

  return { status, start, stop, output, setOutput, strike, wake, warm, levels, readInput, readOutput, matchDb, spectrum, pitch, silence, pickSide, impulse, loadImpulse, clearImpulse };
}
