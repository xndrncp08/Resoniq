"use client";

import { useCallback, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { Button } from "@/components/app/ui";
import { SETS, WORLDS } from "@/components/rig/worlds";
import { db, useAmpControls, useFxEdit, useStudio, useStudioStore, type Audio, type Notify } from "@/components/studio/context";
import { Fader, Footswitch, StudioKnob, StudioSwitch, useSlider } from "@/components/studio/controls";
import { AmpFace, AmpSwatch, CabFace, Faceplate, MiniAmp, MiniPedal, SpeakerMic, Stompbox, pedalInk } from "@/components/studio/hardware";
import Tuner from "@/components/studio/Tuner";
import { createGrips, useKeepInView, useMedia, useRig, type Grips } from "@/components/studio/useRig";
import {
  AMP_DESIGNS, AMP_MODELS, CAB_DESIGNS, CAB_MODELS, EFFECT_DESIGNS, MAX_EFFECTS, MIC_DESIGNS, MICS, SPEAKER_DESIGNS, SPEAKERS,
  chainOrder, newEffect, nudgeEffect, orderEffects, withAmpModel, type Effect, type EffectType,
} from "@/lib/studio/patch";
import { describeEdit } from "@/lib/studio/readout";

// ── Controls that sit on the 3D ones ───────────────────────────────────

/** A real slider over a drawn knob or fader. `travel` is how far a fader goes, in knob radii. */
function GripKnob({ grips, id, label, value, defaultValue, format = (v) => v.toFixed(1), onChange, travel }: { grips: Grips; id: string; label: string; value: number; defaultValue?: number; format?: (v: number) => string; onChange: (v: number) => void; travel?: number }) {
  const slider = useSlider({ value, min: 0, max: 10, step: 0.1, onChange, disabled: false, travel: travel ? () => grips.size(id) * travel : undefined });
  return (
    <div ref={grips.ref(id)} role="slider" tabIndex={0} aria-label={label} aria-valuemin={0} aria-valuemax={10} aria-valuenow={Number(value.toFixed(2))} aria-valuetext={format(value)} {...slider} onDoubleClick={() => defaultValue !== undefined && onChange(defaultValue)} className="st-grip tap-clean">
      <span aria-hidden className="st-tag">{label} <b>{format(value)}</b></span>
    </div>
  );
}

function GripSwitch({ grips, id, label, on, onChange }: { grips: Grips; id: string; label: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button ref={grips.ref(id)} type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} className="st-grip st-grip-press tap-clean">
      <span aria-hidden className="st-tag">{label} <b>{on ? "On" : "Off"}</b></span>
    </button>
  );
}

/** The mic itself: take hold of it and move it across the speaker. */
function GripMic({ grips, position, onPosition }: { grips: Grips; position: number; onPosition: (v: number) => void }) {
  const drag = useRef<{ x: number; v: number } | null>(null);
  const set = (v: number) => onPosition(Math.round(Math.max(0, Math.min(10, v)) * 10) / 10);
  const key = (e: KeyboardEvent) => {
    const step = ({ ArrowRight: 0.5, ArrowUp: 0.5, ArrowLeft: -0.5, ArrowDown: -0.5, PageUp: 2, PageDown: -2 } as Record<string, number>)[e.key];
    const next = e.key === "Home" ? 0 : e.key === "End" ? 10 : step === undefined ? null : position + step;
    if (next === null) return;
    e.preventDefault();
    set(next);
  };
  const end = () => void (drag.current = null);
  return (
    <div
      ref={grips.ref("mic")}
      role="slider"
      tabIndex={0}
      aria-label="Mic position on the speaker"
      aria-valuemin={0}
      aria-valuemax={10}
      aria-valuenow={position}
      aria-valuetext={position < 2 ? `${position.toFixed(1)}, at the centre` : position > 8 ? `${position.toFixed(1)}, at the edge` : position.toFixed(1)}
      onKeyDown={key}
      onPointerDown={(e: PointerEvent<HTMLElement>) => { if (e.button > 0) return; e.currentTarget.setPointerCapture(e.pointerId); e.currentTarget.focus(); drag.current = { x: e.clientX, v: position }; }}
      onPointerMove={(e) => drag.current && set(drag.current.v + (e.clientX - drag.current.x) / (grips.size("mic.step") || 20))}
      onPointerUp={end}
      onPointerCancel={end}
      className="st-grip st-grip-mic tap-clean"
    >
      <span aria-hidden className="st-tag">Drag the mic <b>{position.toFixed(1)}</b></span>
    </div>
  );
}

// ── The stage ──────────────────────────────────────────────────────────

/** Fits a name across the stage: how many characters it has to spread over the width. */
const fit = (text: string, wide: number) => ({ "--n": text.length * wide }) as CSSProperties;

/** What you're working on, lit and life-size, on its own colour, with its name on the wall behind it. Turning something puts the value there instead. */
export default function Stage({ audio, powered, tuning, onTuned, onPower, onAdd, notify }: { audio: Audio; powered: boolean; tuning: boolean; onTuned: () => void; onPower: () => void; onAdd: () => void; notify: Notify }) {
  const store = useStudioStore();
  const patch = useStudio((s) => s.patch);
  const view = useStudio((s) => s.view);
  const selected = useStudio((s) => s.selectedFx);
  const device = useStudio((s) => s.device);
  const lastEdit = useStudio((s) => s.lastEdit);
  const { knobs, switches } = useAmpControls();
  const fxEdit = useFxEdit();
  const { edit, selectFx } = store.getState();
  const { amp, cab, effects } = patch;
  const e = effects.find((x) => x.id === selected) ?? effects[0];
  const impulse = !!audio.impulse && cab.on;

  const host = useRef<HTMLDivElement>(null);
  const [grips] = useState(createGrips);
  const { readOutput } = audio;
  const level = useCallback(() => Math.max(0, Math.min(1, (readOutput().rms + 46) / 34)), [readOutput]);
  const fx = e?.id ?? null;
  const look = useMemo(() => ({ view, fx, playing: powered, impulse }), [view, fx, powered, impulse]);
  // A hardware preset has its own panel, not one of these amps', so it keeps the drawn one.
  const mode = useRig({ host, patch, look, level, place: grips.place, off: !!device });
  const wide = useMedia("(min-width: 1024px)");
  const live = mode === "live";

  const name = view === "amp" ? (device?.name ?? AMP_DESIGNS[amp.model].name) : view === "cab" ? CAB_DESIGNS[cab.model].name : e ? EFFECT_DESIGNS[e.type].name : "No pedals";
  // A new amp or cabinet is already named on the wall.
  const readout = lastEdit && !lastEdit.key.endsWith(".model") ? describeEdit(lastEdit.key, patch) : null;
  const setAmp = (k: string, v: number | boolean) => edit(`amp.${k}`, (p) => ({ ...p, amp: { ...p.amp, [k]: v } }));
  const setMic = (v: number) => edit("cab.micPosition", (p) => ({ ...p, cab: { ...p.cab, micPosition: v } }));
  const face = { model: amp.model, amp, knobs, switches, powered, onKnob: setAmp, onSwitch: setAmp, onPower };
  const micable = cab.on && !impulse;
  const params = e ? (device?.effectParams[e.type] ?? EFFECT_DESIGNS[e.type].params) : [];
  const setParam = (key: string, v: number) => e && fxEdit(e.id, key, (x) => ({ ...x, params: { ...x.params, [key]: v } }));
  const eqDb = (v: number) => db(((v - 5) / 5) * 12);

  return (
    <>
      <div className="st-stage" data-view={view} data-mode={mode} style={{ "--set": view === "amp" ? WORLDS[amp.model] : view === "cab" ? SETS[3] : SETS[1], "--set-ink": view === "fx" ? "#141210" : "#fff" } as CSSProperties}>
        <div aria-hidden className="st-wall">
          <span key={`name-${lastEdit?.at ?? 0}`} className={readout ? "st-word st-back" : "st-word"} style={fit(name, 0.41)}>{name}</span>
          {readout && lastEdit && <span key={lastEdit.at} className="st-word studio-readout" style={fit(readout, 0.46)}>{readout}</span>}
        </div>
        <div ref={host} aria-hidden className="st-scene" />

        {view === "amp" && (live && wide ? (
          <div role="group" aria-label={`${name} panel`} className="st-grips">
            {switches.map((s) => <GripSwitch key={s.key} grips={grips} id={`amp.${s.key}`} label={s.label} on={amp[s.key]} onChange={(v) => setAmp(s.key, v)} />)}
            {knobs.map((k) => <GripKnob key={k.key} grips={grips} id={`amp.${k.key}`} label={k.label} value={amp[k.key]} defaultValue={5} onChange={(v) => setAmp(k.key, v)} />)}
            <GripSwitch grips={grips} id="amp.power" label="Power" on={powered} onChange={onPower} />
          </div>
        ) : !live && <div className="st-flat">{wide ? <AmpFace {...face} title={device?.name} /> : <span className="st-small"><MiniAmp model={amp.model} powered={powered} width={128} /></span>}</div>)}

        {view === "cab" && (live ? micable && <div className="st-grips"><GripMic grips={grips} position={cab.micPosition} onPosition={setMic} /></div>
          : <div className="st-flat st-flat-cab"><SpeakerMic position={cab.micPosition} distance={cab.micDistance} disabled={!micable} onPosition={setMic} /></div>)}

        {view === "fx" && !e && <div className="st-flat st-none"><h2>Nothing on the board</h2><p>Drives go in front of the amp. Modulation, delay and reverb usually sound best after it.</p><Button variant="primary" icon="plus" onClick={onAdd}>Add pedal</Button></div>}
        {view === "fx" && e && (live ? (
          <div className="st-grips">
            {/* Step across to a pedal beside this one. The chain above does the same for keyboards and screen readers. */}
            {effects.map((x) => x.id !== e.id && <div key={x.id} ref={grips.ref(`pedal.${x.id}`)} aria-hidden className="st-grip st-neighbour" onClick={() => selectFx(x.id)} />)}
            {wide && (
              <div key={e.id} role="group" aria-label={`${name} controls`}>
                {params.map((p) => <GripKnob key={p.key} grips={grips} id={`fx.${e.id}.${p.key}`} label={p.label} value={e.params[p.key]} defaultValue={EFFECT_DESIGNS[e.type].params.find((x) => x.key === p.key)?.default} format={e.type === "eq" ? eqDb : undefined} travel={e.type === "eq" ? 3.24 : undefined} onChange={(v) => setParam(p.key, v)} />)}
                <GripSwitch grips={grips} id={`fx.${e.id}.on`} label={`${name} ${e.on ? "on" : "bypassed"}`} on={e.on} onChange={(on) => fxEdit(e.id, "on", (x) => ({ ...x, on }))} />
              </div>
            )}
          </div>
        ) : <div className="st-flat">{wide ? <Stompbox effect={e} controls={<PedalControls effect={e} params={params} set={setParam} />} foot={<PedalFoot effect={e} />} /> : <span className="st-small"><MiniPedal effect={e} /></span>}</div>)}

        {view === "cab" && wide && <CabPanel audio={audio} notify={notify} />}
        {tuning && <Tuner audio={audio} onDone={onTuned} />}
      </div>

      {!wide && view === "amp" && <div className="st-deck"><Faceplate {...face} /></div>}
      {!wide && view === "cab" && <div className="st-deck"><CabPanel audio={audio} notify={notify} /></div>}
      {!wide && view === "fx" && e && (
        <div className="st-deck">
          <div className="st-deck-pedal" style={{ background: EFFECT_DESIGNS[e.type].color }}><PedalControls effect={e} params={params} set={setParam} /><PedalFoot effect={e} /></div>
        </div>
      )}
      {view === "amp" && <AmpShelf />}
      {view === "cab" && <CabShelf />}
      {view === "fx" && e && <PedalShelf effect={e} />}
    </>
  );
}

function PedalControls({ effect: e, params, set }: { effect: Effect; params: readonly { key: string; label: string }[]; set: (key: string, v: number) => void }) {
  const ink = pedalInk(e);
  const d = EFFECT_DESIGNS[e.type];
  if (e.type === "eq") {
    return (
      <div className="flex w-full justify-between rounded-md bg-black/10 px-1 py-2">
        {params.map((p) => <Fader key={p.key} label={p.label} value={e.params[p.key]} defaultValue={5} ink={ink} format={(v) => db(((v - 5) / 5) * 12)} onChange={(v) => set(p.key, v)} />)}
      </div>
    );
  }
  return params.map((p) => <StudioKnob key={p.key} label={p.label} value={e.params[p.key]} defaultValue={d.params.find((x) => x.key === p.key)?.default} look="pedal" size={54} ink={ink} onChange={(v) => set(p.key, v)} />);
}

function PedalFoot({ effect: e }: { effect: Effect }) {
  const fxEdit = useFxEdit();
  return <Footswitch on={e.on} label={`${EFFECT_DESIGNS[e.type].name} ${e.on ? "on" : "bypassed"}`} onChange={(on) => fxEdit(e.id, "on", (x) => ({ ...x, on }))} size={56} />;
}

// ── The shelf under the stage: what else there is to try ───────────────

/** Every amp in its own colour. The one that's out has its tile open onto the stage. */
function AmpShelf() {
  const shelf = useRef<HTMLDivElement>(null);
  const { edit } = useStudioStore().getState();
  const model = useStudio((s) => s.patch.amp.model);
  const slot = useStudio((s) => s.patch.device?.ampSlot);
  useKeepInView(shelf, model + slot);
  const device = useStudio((s) => s.device);
  if (device) {
    return (
      <div ref={shelf} role="radiogroup" aria-label="Amp type" className="st-shelf scrollbar-none">
        {device.amps.map((a) => <button key={a.slot} type="button" role="radio" aria-checked={slot === a.slot} onClick={() => edit("device.amp", (p) => ({ ...p, device: { ...p.device!, ampSlot: a.slot } }))} className="st-tile" style={{ "--tile": slot === a.slot ? WORLDS[model] : "#2b2926" } as CSSProperties}><b>{a.label}</b></button>)}
      </div>
    );
  }
  return (
    <div ref={shelf} role="radiogroup" aria-label="Amp" className="st-shelf scrollbar-none">
      {AMP_MODELS.map((m) => {
        const d = AMP_DESIGNS[m];
        return (
          <button key={m} type="button" role="radio" aria-checked={model === m} aria-label={`${d.name}, ${d.character}`} title={d.tagline} onClick={() => edit("amp.model", (p) => withAmpModel(p, m))} className="st-tile" style={{ "--tile": WORLDS[m] } as CSSProperties}>
            <AmpSwatch model={m} />
            <span><b>{d.name}</b><small>{d.character.replace("-", " ")}</small></span>
          </button>
        );
      })}
    </div>
  );
}

function CabShelf() {
  const { edit } = useStudioStore().getState();
  const model = useStudio((s) => s.patch.cab.model);
  const shelf = useRef<HTMLDivElement>(null);
  useKeepInView(shelf, model);
  return (
    <div ref={shelf} role="radiogroup" aria-label="Cabinet" className="st-shelf scrollbar-none">
      {CAB_MODELS.map((m) => {
        const d = CAB_DESIGNS[m];
        return (
          <button key={m} type="button" role="radio" aria-checked={model === m} onClick={() => edit("cab.model", (p) => ({ ...p, cab: { ...p.cab, model: m } }))} className="st-tile" style={{ "--tile": model === m ? SETS[3] : "#2b2926" } as CSSProperties}>
            <CabFace model={m} width={44} />
            <span><b>{d.name}</b><small>{d.label}</small></span>
          </button>
        );
      })}
    </div>
  );
}

/** Mic, speaker and your own impulse response. The first two are always out; the rest is one step away. */
function CabPanel({ audio, notify }: { audio: Audio; notify: Notify }) {
  const { edit } = useStudioStore().getState();
  const cab = useStudio((s) => s.patch.cab);
  const device = useStudio((s) => s.device);
  const file = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(false);
  const ir = audio.impulse;
  const off = !cab.on || (!!ir && cab.on);
  async function load(f: File | undefined) {
    if (!f) return;
    setLoading(true);
    try {
      await audio.loadImpulse(f);
      notify(`Loaded the impulse response “${f.name}”.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : "That impulse response couldn't be loaded.", "error");
    } finally {
      setLoading(false);
      if (file.current) file.current.value = "";
    }
  }
  return (
    <div className="st-panel">
      <div className="flex items-start gap-6">
        {(!device || device.canBypassCab) && <StudioSwitch label="Cabinet" on={cab.on} onChange={(on) => edit("cab.on", (p) => ({ ...p, cab: { ...p.cab, on } }))} />}
        <StudioKnob label="Mic distance" wide value={cab.micDistance} defaultValue={2} size={48} disabled={off} format={(v) => (v < 2 ? `${v.toFixed(1)} close` : v > 7 ? `${v.toFixed(1)} far` : v.toFixed(1))} onChange={(v) => edit("cab.micDistance", (p) => ({ ...p, cab: { ...p.cab, micDistance: v } }))} />
        <p className="max-w-[26ch] text-sm leading-snug text-[#d6d2c9]">{!cab.on ? "The cabinet is off, so you're hearing the amp's direct output." : ir ? "Your impulse response is standing in for the speaker and mic." : "Move the mic across the speaker: bright at the centre, darker at the edge. Closer adds bass."}</p>
      </div>
      {!device && (
        <>
          <fieldset disabled={off}>
            <legend>Microphone</legend>
            <div role="radiogroup" aria-label="Microphone" className="st-seg">
              {MICS.map((m) => <button key={m} type="button" role="radio" aria-checked={cab.mic === m} title={MIC_DESIGNS[m].label} onClick={() => edit("cab.mic", (p) => ({ ...p, cab: { ...p.cab, mic: m } }))}>{MIC_DESIGNS[m].name}</button>)}
            </div>
            <p className="mt-1.5 text-[13px] text-[#c9c5bd]">{MIC_DESIGNS[cab.mic].label}</p>
          </fieldset>
          <fieldset disabled={off}>
            <legend>Speaker</legend>
            <div role="radiogroup" aria-label="Speaker" className="grid grid-cols-2 gap-1">
              {SPEAKERS.map((sp) => <button key={sp} type="button" role="radio" aria-checked={cab.speaker === sp} title={SPEAKER_DESIGNS[sp].label} onClick={() => edit("cab.speaker", (p) => ({ ...p, cab: { ...p.cab, speaker: sp } }))} className="st-choice">{SPEAKER_DESIGNS[sp].name}</button>)}
            </div>
            <p className="mt-1.5 text-[13px] text-[#c9c5bd]">{SPEAKER_DESIGNS[cab.speaker].label}</p>
          </fieldset>
        </>
      )}
      <details open={!!ir || undefined}>
        <summary>Use your own impulse response</summary>
        <p className="mt-2 text-sm text-[#d6d2c9]">{ir ? `${ir.name}, ${(ir.seconds * 1000).toFixed(0)} ms. ` : ""}It replaces the speaker and mic by real convolution, and stays on this device for this session: saved sounds and shared links use the built-in cabinet.</p>
        <div className="mt-2 flex gap-2">
          <Button size="sm" onClick={() => file.current?.click()} disabled={loading}>{loading ? "Loading…" : ir ? "Replace IR" : "Load IR (.wav)"}</Button>
          {ir && <Button size="sm" variant="ghost" onClick={() => { audio.clearImpulse(); notify("Back to the built-in cabinet."); }}>Remove</Button>}
        </div>
        <input ref={file} type="file" accept=".wav,audio/wav,audio/x-wav,audio/*" className="hidden" onChange={(e) => void load(e.target.files?.[0])} />
      </details>
    </div>
  );
}

/** What each pedal really does in the audio graph (so nothing is a mystery). */
const PEDAL_NOTES: Record<EffectType, string> = {
  compressor: "A real dynamics compressor: Sustain lowers the threshold and raises the ratio, with make-up gain.",
  boost: "Clean gain up to +20 dB with a treble tilt. In front of a driven amp it adds saturation; after the cab it's a volume boost.",
  overdrive: "A mid-humped soft clipper that keeps some clean low end; Tone sweeps a low-pass after it.",
  distortion: "Hard clipping with a mid pre-emphasis; Filter sweeps the top end from dark to fizzy.",
  fuzz: "Exponential clipping with a tone control that fades from bassy to trebly, scooping the mids in between.",
  wah: "A resonant low-pass. Fixed parks it where Pedal is set; Auto sweeps around it at Speed across Range.",
  gate: "Mutes the signal when the level going into it falls below Threshold; Release sets how gently it closes.",
  eq: "Six peaking bands, ±12 dB each, and an output level.",
  chorus: "A short modulated delay blended with the dry signal.",
  flanger: "A very short modulated delay with feedback (Regen) for the jet sweep.",
  phaser: "Four all-pass stages swept by an LFO, mixed with the dry signal.",
  tremolo: "Volume modulated by an LFO.",
  delay: "Feedback delay up to 1.2 s. Analog is darker, Tape wobbles, Dual adds a second tap.",
  reverb: "Convolution with an impulse generated in your browser for each type and decay.",
};

function PedalShelf({ effect: e }: { effect: Effect }) {
  const store = useStudioStore();
  const effects = useStudio((s) => s.patch.effects);
  const device = useStudio((s) => s.device);
  const fxEdit = useFxEdit();
  const { edit, selectFx } = store.getState();
  const d = EFFECT_DESIGNS[e.type];
  const voices = device?.voices[e.type] ?? d.voices;
  const order = chainOrder(effects);
  const pos = order.indexOf(e.id);
  const remove = () => {
    const i = effects.findIndex((x) => x.id === e.id);
    edit("fx.remove", (p) => ({ ...p, effects: p.effects.filter((x) => x.id !== e.id) }));
    selectFx(effects[i + 1]?.id ?? effects[i - 1]?.id ?? null);
  };
  const duplicate = () => {
    const copy = { ...newEffect(e.type, undefined, e.placement), on: e.on, voice: e.voice, params: { ...e.params } };
    edit("fx.add", (p) => {
      const at = p.effects.findIndex((x) => x.id === e.id);
      return { ...p, effects: orderEffects([...p.effects.slice(0, at + 1), copy, ...p.effects.slice(at + 1)]) };
    });
    selectFx(copy.id);
  };
  return (
    <div className="st-bench">
      <div className="min-w-0 flex-1 basis-80">
        <h2>{d.name} <span>{d.kind}, {e.on ? "on" : "bypassed"}, {e.placement === "pre" ? "before the amp" : "after the cabinet"}</span></h2>
        <p>{PEDAL_NOTES[e.type]}</p>
      </div>
      {voices && (
        <div role="radiogroup" aria-label={`${d.name} type`} className="st-seg">
          {voices.map((v) => <button key={v} type="button" role="radio" aria-checked={e.voice === v} onClick={() => fxEdit(e.id, "voice", (x) => ({ ...x, voice: v }))}>{v}</button>)}
        </div>
      )}
      <div className="flex flex-wrap gap-1.5">
        {!device && (
          <>
            <Button size="sm" onClick={() => edit("fx.order", (p) => ({ ...p, effects: nudgeEffect(p.effects, e.id, -1) }))} disabled={pos === 0}>Earlier</Button>
            <Button size="sm" onClick={() => edit("fx.order", (p) => ({ ...p, effects: nudgeEffect(p.effects, e.id, 1) }))} disabled={pos === order.length - 1}>Later</Button>
            <Button size="sm" onClick={() => edit("fx.order", (p) => ({ ...p, effects: orderEffects(p.effects.map((x) => (x.id === e.id ? { ...x, placement: x.placement === "pre" ? "post" : "pre" } : x))) }))}>
              {e.placement === "pre" ? "Move after the cab" : "Move before the amp"}
            </Button>
            <Button size="sm" onClick={duplicate} disabled={effects.length >= MAX_EFFECTS}>Duplicate</Button>
          </>
        )}
        <Button size="sm" variant="danger" onClick={remove}>Remove</Button>
      </div>
    </div>
  );
}
