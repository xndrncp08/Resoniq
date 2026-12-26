"use client";

import { useEffect, useRef, useState } from "react";
import Icon from "@/components/icons/Icon";
import { IconButton } from "@/components/app/ui";
import { db, useStudio, useStudioStore, type Audio } from "@/components/studio/context";
import { Meter, StudioKnob, StudioSwitch } from "@/components/studio/controls";
import ResponseCurve from "@/components/studio/ResponseCurve";
import { useAudioDevices } from "@/components/studio/useAudioDevices";
import type { SourceKind } from "@/components/studio/useStudioAudio";
import { usePreferences } from "@/lib/stores/preferences";
import { GATE_RANGE, LEVEL_RANGE } from "@/lib/studio/patch";

/** Lit while the gate is shut, while the limiter is holding the output down, and when the interface has clipped. Written straight to the DOM. */
function Lamps({ audio, playing }: { audio: Audio; playing: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const { levels } = audio;
  useEffect(() => {
    const [gate, limit, clip] = root.current!.children as unknown as HTMLElement[];
    const set = (el: HTMLElement, on: boolean) => el.toggleAttribute("data-lit", on);
    if (!playing) { set(gate, false); set(limit, false); set(clip, false); return; }
    const timer = setInterval(() => {
      const l = levels();
      set(gate, !!l && !l.gateOpen);
      set(limit, !!l && l.held < -0.5);
      set(clip, !!l?.clipped);
    }, 80);
    return () => clearInterval(timer);
  }, [levels, playing]);
  return <div ref={root} aria-hidden className="st-lamps"><span title="The gate is holding the input shut">Gate</span><span title="The limiter is holding the output under full scale. Turn Output down for more punch.">Limit</span><span title="What's coming in is overloading. Turn the gain down on your interface.">Clip</span></div>;
}

/** What's feeding the chain, what's coming out, and what it looks like. Stays in reach at the bottom of the window. */
export default function Desk({ audio, impulse, tuning, onTune }: { audio: Audio; impulse: boolean; tuning: boolean; onTune: (on: boolean) => void }) {
  const store = useStudioStore();
  const patch = useStudio((s) => s.patch);
  const { input, output, gate } = patch;
  const { edit } = store.getState();
  const [source, setSource] = useState<SourceKind>("demo");
  const [file, setFile] = useState<File | null>(null);
  const [deviceId, setDeviceId] = useState("");
  const [side, setSide] = useState("");
  const matching = usePreferences((s) => s.matchLoudness);
  const setMatching = usePreferences((s) => s.setMatchLoudness);
  // Narrow screens keep Play and the meters in one row; the source and levels open above them.
  const [setup, setSetup] = useState(false);
  const playing = audio.status.state === "playing";
  const supported = typeof window === "undefined" || typeof window.AudioContext !== "undefined";
  const live = audio.status.live;
  const devices = useAudioDevices("audioinput", source === "live", deviceId, live);
  const canRoute = typeof window !== "undefined" && "AudioContext" in window && "setSinkId" in AudioContext.prototype;
  const outputs = useAudioDevices("audiooutput", source === "live" && canRoute, audio.output, live);
  // Going out through the interface it came in on skips the computer's own speakers, which can add 30 ms.
  const own = live && (audio.status.latencyMs ?? 0) >= 30 && outputs.find((o) => o.id !== audio.output && o.group && o.group === devices.find((d) => d.label === live.label)?.group);
  const go = () => (playing ? audio.stop() : void audio.start(source, file ?? undefined, deviceId || undefined));
  return (
    <section aria-label="Transport" className="st-desk">
      <button type="button" className="st-key st-play" data-live={playing || undefined} onClick={go} disabled={!supported || audio.status.state === "starting" || (source === "file" && !file)}>
        <Icon name={playing ? "pause" : "play"} size={20} />{audio.status.state === "starting" ? "Starting…" : playing ? "Stop" : source === "live" ? "Play live" : "Play"}
      </button>
      <div id="studio-setup" className="st-setup" data-open={setup || undefined}>
        <div className="st-source">
          <div className="flex flex-wrap items-center gap-2">
            <div role="radiogroup" aria-label="Sound source" className="st-seg">
              {([["demo", "Demo riff"], ["file", "Your file"], ["live", "Live input"]] as const).map(([k, text]) => (
                <button key={k} type="button" role="radio" aria-checked={source === k} onClick={() => { setSource(k); onTune(false); if (audio.status.state !== "off") audio.stop(); }}>{text}</button>
              ))}
            </div>
            {source === "file" && (
              <label className="min-w-0">
                <span className="sr-only">Audio file</span>
                <input type="file" accept="audio/*" onChange={(e) => { setFile(e.target.files?.[0] ?? null); if (playing) audio.stop(); }} className="max-w-[14rem] text-[13px] text-[#c9c5bd] file:mr-2 file:h-8 file:rounded-md file:border-0 file:bg-[#45413b] file:px-3 file:font-semibold file:text-white" />
              </label>
            )}
            {source === "live" && (
              <>
                <label>
                  <span className="sr-only">Input device</span>
                  <select value={deviceId} onChange={(e) => { setDeviceId(e.target.value); if (playing) void audio.start("live", undefined, e.target.value || undefined); }} className="h-9 max-w-[11rem] rounded-md bg-[#2b2926] px-2 text-[13px]">
                    <option value="">Default input</option>
                    {devices.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
                  </select>
                </label>
                {live && live.channels > 1 && (
                  <label>
                    <span className="sr-only">Which input your guitar is in</span>
                    <select value={side} onChange={(e) => { setSide(e.target.value); audio.pickSide(e.target.value === "" ? null : Number(e.target.value)); }} className="h-9 rounded-md bg-[#2b2926] px-2 text-[13px]">
                      <option value="">All inputs</option>
                      {Array.from({ length: live.channels }, (_, i) => <option key={i} value={i}>Input {i + 1}</option>)}
                    </select>
                  </label>
                )}
                {outputs.length > 0 && (
                  <label>
                    <span className="sr-only">Hear it through</span>
                    <select value={audio.output} onChange={(e) => audio.setOutput(e.target.value)} className="h-9 max-w-[11rem] rounded-md bg-[#2b2926] px-2 text-[13px]">
                      <option value="">Default output</option>
                      {outputs.map((d) => <option key={d.id} value={d.id}>Out: {d.label}</option>)}
                    </select>
                  </label>
                )}
                {playing && <button type="button" className="st-tune" aria-pressed={tuning} onClick={() => onTune(!tuning)}>Tuner</button>}
              </>
            )}
          </div>
          <p role="status" aria-live="polite" className={audio.status.state === "error" ? "text-danger" : "text-[#c9c5bd]"}>
            {!supported
              ? "This browser has no Web Audio, so the studio can't make sound here. The controls still edit and save."
              : audio.status.message ??
                (playing
                  ? source === "live" ? `${live?.processed ? "This browser is processing your input like a phone call, so it won't sound right. Another browser may not." : `Live from ${live?.label || "your input"}, about ${audio.status.latencyMs ?? "?"} ms.`} ${own ? `Hear it through ${own.label} for a shorter delay.` : "Use headphones to avoid feedback."}` : "Looping. Turn anything and hear it change."
                  : source === "file" ? "Your file stays on this device. A dry DI track shows the amp best."
                  : source === "live" ? "Plug in through an audio interface. Nothing is recorded or uploaded."
                  : "A synthesized DI guitar riff, generated in your browser.")}
          </p>
        </div>
        <div className="st-scope"><ResponseCurve patch={patch} impulse={impulse} spectrum={playing ? audio.spectrum : null} /></div>
        <div className="st-levels">
          <StudioKnob label="Input" value={input} min={LEVEL_RANGE.min} max={LEVEL_RANGE.max} step={0.5} defaultValue={0} format={db} size={40} accent="#fff" onChange={(v) => edit("input", (p) => ({ ...p, input: v }))} />
          <StudioSwitch label="Gate" on={gate.on} onChange={(on) => edit("gate.on", (p) => ({ ...p, gate: { ...p.gate, on } }))} />
          <StudioKnob label="Threshold" value={gate.threshold} min={GATE_RANGE.min} max={GATE_RANGE.max} step={1} defaultValue={-70} size={40} accent="#fff" format={(v) => `${v.toFixed(0)} dB`} disabled={!gate.on} onChange={(v) => edit("gate.threshold", (p) => ({ ...p, gate: { ...p.gate, threshold: v } }))} />
          <StudioKnob label="Output" value={output} min={LEVEL_RANGE.min} max={LEVEL_RANGE.max} step={0.5} defaultValue={0} format={db} size={40} accent="#fff" onChange={(v) => edit("output", (p) => ({ ...p, output: v }))} />
          <span title="Plays every sound at the same loudness when you switch. Saved settings aren't changed."><StudioSwitch label="Match" on={matching} onChange={setMatching} /></span>
        </div>
      </div>
      <div className="st-meters">
        <Meter read={playing ? audio.readInput : null} label="In" />
        <Meter read={playing ? audio.readOutput : null} label="Out" />
        <Lamps audio={audio} playing={playing} />
      </div>
      <IconButton icon="fader" label={setup ? "Hide source and levels" : "Source and levels"} aria-expanded={setup} aria-controls="studio-setup" onClick={() => setSetup((o) => !o)} className={`lg:hidden ${setup ? "bg-[#45413b]" : ""}`} />
      {/* The status line above is folded away on narrow screens, so a failure to start also shows here. */}
      {!setup && (audio.status.state === "error" || !supported) && <p className="basis-full text-[13px] text-danger lg:hidden">{audio.status.message ?? "This browser has no Web Audio, so the studio can't make sound here."}</p>}
    </section>
  );
}
