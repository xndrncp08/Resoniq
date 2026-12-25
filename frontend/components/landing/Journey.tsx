"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import Icon from "@/components/icons/Icon";
import Poster from "@/components/landing/Poster";
import { PlayRiff, usePatch, useSound } from "@/components/landing/Sound";
import { SETS, WORLDS } from "@/components/rig/worlds";
import { canDrawRig } from "@/components/rig/support";
import type { Rig } from "@/components/landing/scene";
import { AMP_LOOKS } from "@/components/studio/looks";
import { soundHash } from "@/lib/studio/handoff";
import { AMP_DESIGNS, AMP_MODELS, CAB_DESIGNS, EFFECT_DESIGNS, EFFECT_TYPES, MICS, MIC_DESIGNS, withAmpModel, type AmpKnob, type EffectType, type StudioPatch } from "@/lib/studio/patch";
import { CHORD_NAMES, MODES, type ChordName } from "@/lib/studio/strings";

const PEDALS: EffectType[] = ["delay", "chorus", "fuzz", "overdrive"];

const ease = (t: number) => t * t * (3 - 2 * t);
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

function Slider({ label, value, onChange, ends }: { label: string; value: number; onChange: (v: number) => void; ends?: [string, string] }) {
  return (
    <label className="strip">
      <span className="strip-label">{label}<output>{value.toFixed(1)}</output></span>
      <input type="range" min={0} max={10} step={0.1} value={value} onChange={(e) => onChange(Number(e.target.value))} aria-label={ends ? `${label}, from ${ends[0]} to ${ends[1]}` : label} />
      {ends && <span aria-hidden className="strip-ends"><span>{ends[0]}</span><span>{ends[1]}</span></span>}
    </label>
  );
}

/** The rig as a picture: what's there before the live one arrives, and instead of it where it can't run. */
function Still({ stop }: { stop: string }) {
  return (
    <picture key={stop} className="still">
      <source media="(max-aspect-ratio: 19/20)" srcSet={`/landing/${stop}-tall.webp`} />
      <img src={`/landing/${stop}-wide.webp`} alt="" width={1600} height={1000} loading={stop === "strings" ? "eager" : "lazy"} />
    </picture>
  );
}

function Next({ to, children }: { to: string; children: string }) {
  return <a href={`#${to}`} className="key next">{children}<Icon name="arrow-down" size={18} /></a>;
}

/** The signal path in words, as it stands now. */
function signalPath(p: StudioPatch) {
  const name = (e: StudioPatch["effects"][number]) => `${EFFECT_DESIGNS[e.type].name}, ${EFFECT_DESIGNS[e.type].kind.toLowerCase()}`;
  const on = p.effects.filter((e) => e.on);
  return [
    ...on.filter((e) => e.placement === "pre").map(name),
    `${AMP_DESIGNS[p.amp.model].name}, ${AMP_DESIGNS[p.amp.model].knobs[0].label.toLowerCase()} at ${p.amp.gain}`,
    `${CAB_DESIGNS[p.cab.model].name}, ${MIC_DESIGNS[p.cab.mic].name.toLowerCase()} mic`,
    ...on.filter((e) => e.placement === "post").map(name),
  ];
}

/**
 * The first half of the landing page: one signal path, from a string to a
 * speaker, that you play your way down. Each stop is an ordinary section with
 * ordinary controls; the 3D rig behind them mirrors and drives the same patch.
 */
export default function Journey({ signedIn }: { signedIn: boolean }) {
  const sound = useSound();
  const patch = usePatch();
  const { store, pluck, turnStrings, level } = sound;
  const [mode, setMode] = useState<"still" | "loading" | "live">("loading");

  // Pictures of the later stops are only fetched by someone who gets there before the live rig does.
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const seen = () => setScrolled(true);
    addEventListener("scroll", seen, { once: true, passive: true });
    return () => removeEventListener("scroll", seen);
  }, []);
  const pictures = mode === "still" || (mode === "loading" && scrolled);

  const root = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const headline = useRef<HTMLDivElement>(null);
  const rig = useRef<Rig | null>(null);
  const at = useRef(0);

  const { edit } = store.getState();
  const setAmp = (key: AmpKnob, v: number) => edit(`amp.${key}`, (p) => ({ ...p, amp: { ...p.amp, [key]: v } }));
  const setCab = (c: Partial<StudioPatch["cab"]>) => edit(`cab.${Object.keys(c)[0]}`, (p) => ({ ...p, cab: { ...p.cab, ...c } }));
  const stomp = (type: EffectType) => edit(`fx.${type}`, (p) => ({ ...p, effects: p.effects.map((e) => (e.type === type ? { ...e, on: !e.on } : e)) }));

  // Scroll position → where along the signal path, which colour the set is, and which panel is in view.
  const world = WORLDS[patch.amp.model];
  useEffect(() => {
    const el = root.current!, set = stage.current!;
    const legs = [...el.querySelectorAll<HTMLElement>("[data-leg]")];
    const panels = legs.map((l) => l.querySelector<HTMLElement>("[data-panel]")!);
    const colors = SETS.map((c) => c ?? world);
    let tops: number[] = [], view = 1;
    const measure = () => { view = innerHeight; tops = legs.map((l) => l.offsetTop); place(); };
    const place = () => {
      const y = scrollY - el.offsetTop;
      let i = 0;
      while (i < tops.length - 1 && y >= tops[i + 1] - view) i++;
      // `i` is the leg we're on or leaving; the camera moves while its panel scrolls away.
      const from = Math.max(0, y >= tops[i] ? i : i - 1);
      const next = Math.min(from + 1, tops.length - 1);
      const t = next === from ? 0 : clamp01((y - (tops[next] - view)) / view);
      const hold = clamp01((y - tops[from]) / Math.max(1, (tops[next] ?? 0) - view - tops[from]));
      at.current = from + (next === from ? 0 : 0.05 * hold * (1 - t) + ease(t));
      rig.current?.travel(Math.min(at.current, tops.length - 1));
      const mixed = ease(clamp01((t - 0.2) / 0.6));
      set.style.backgroundColor = mixed <= 0 ? colors[from] : mixed >= 1 ? colors[next] : `color-mix(in oklab, ${colors[from]}, ${colors[next]} ${(mixed * 100).toFixed(1)}%)`;
      panels.forEach((p, n) => { p.style.opacity = n === from ? String(1 - clamp01((t - 0.06) / 0.3)) : n === next ? String(clamp01((t - 0.72) / 0.24)) : "0"; });
      const past = y > el.offsetHeight - 72;
      document.documentElement.dataset.ground = past || Math.round(from + mixed) === 4 ? "floor" : Math.round(from + mixed) === 1 ? "bright" : "set";
    };
    measure();
    addEventListener("scroll", place, { passive: true });
    addEventListener("resize", measure);
    return () => {
      removeEventListener("scroll", place);
      removeEventListener("resize", measure);
      delete document.documentElement.dataset.ground;
    };
  }, [world]);

  // The live rig: downloaded once the page itself is up, drawn over the still, dropped again if the browser can't keep it.
  const setters = useRef({ stomp, setAmp, setCab });
  useEffect(() => { setters.current = { stomp, setAmp, setCab }; });
  useEffect(() => {
    const set = stage.current!, hands = root.current!;
    const letters = [...headline.current!.querySelectorAll<HTMLElement>(".poster-line")].map((line) => [...line.children] as HTMLElement[]);
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let cancelled = false, idle = 0, still = true;
    let cleanup = () => {};
    const load = async () => {
      // Waits for a quiet moment too: a browser's first look at the graphics card can take a third of a second.
      if (!canDrawRig()) return setMode("still");
      const { createRig } = await import("@/components/landing/scene");
      if (cancelled) return;
      const canvas = document.createElement("canvas");
      canvas.setAttribute("aria-hidden", "true");
      set.append(canvas);
      let made: Rig | null = null;
      const drop = () => { made?.dispose(); made = null; rig.current = null; canvas.remove(); };
      cleanup = drop;
      try {
        made = await createRig({
          canvas, stage: set, hands, patch: store.getState().patch, reduced,
          onPluck(i, velocity, tapped) { if (tapped) turnStrings(true); pluck(i, velocity); },
          onPedal: (t) => setters.current.stomp(t),
          onKnob: (k, v) => setters.current.setAmp(k, v),
          onMic: (micPosition) => setters.current.setCab({ micPosition }),
          onLost() { drop(); setMode("still"); },
          level,
          // The headline is strung on the same string: each letter rides the wave where it stands.
          onRing(shape) {
            if (reduced || (still && !shape)) return;
            still = !shape;
            for (const line of letters) line.forEach((letter, k) => {
              let d = 0;
              if (shape) for (let n = 0; n < MODES; n++) d += shape[n] * Math.sin((n + 1) * Math.PI * ((k + 0.7) / (line.length + 0.4)));
              letter.style.transform = shape ? `translateY(${(d * 260).toFixed(2)}px)` : "";
            });
          },
        });
      } catch {
        drop();
        if (!cancelled) setMode("still");
        return;
      }
      if (cancelled) return drop();
      rig.current = made;
      made.setPatch(store.getState().patch);
      made.travel(at.current);
      setMode("live");
      // The sound engine is small; having it here means the first note isn't late.
      void import("@/lib/studio/audio");
      void import("@/lib/studio/strings");
    };
    const queue = () => { idle = typeof requestIdleCallback === "function" ? requestIdleCallback(() => void load(), { timeout: 1200 }) : window.setTimeout(() => void load(), 200); };
    if (document.readyState === "complete") queue();
    else addEventListener("load", queue, { once: true });
    const io = new IntersectionObserver(([e]) => rig.current?.setVisible(e.isIntersecting));
    io.observe(set);
    return () => {
      cancelled = true;
      removeEventListener("load", queue);
      if (typeof cancelIdleCallback === "function") cancelIdleCallback(idle);
      else clearTimeout(idle);
      io.disconnect();
      cleanup();
    };
  }, [store, pluck, turnStrings, level]);

  useEffect(() => rig.current?.setPatch(patch), [patch]);

  const strum = (name: ChordName) => {
    sound.setChord(name);
    turnStrings(true);
    for (let i = 0; i < 6; i++) setTimeout(() => (rig.current ? rig.current.pluck(i, 0.62) : pluck(i, 0.62)), i * 34);
  };

  const amp = AMP_DESIGNS[patch.amp.model];
  const error = sound.status.state === "error" ? sound.status.message : null;
  const isOn = (t: EffectType) => patch.effects.some((e) => e.type === t && e.on);

  return (
    <div ref={root} className="journey" data-mode={mode} onPointerUp={sound.stringsOn ? sound.wake : undefined}>
      <div ref={stage} className="stage" style={{ backgroundColor: SETS[0]! }} aria-hidden />

      <section data-leg id="strings" aria-labelledby="hero-title" className="leg leg-hero">
        <div data-panel className="panel-pin">
          <Still stop="strings" />
          <div ref={headline} className="copy">
            <Poster as="h1" id="hero-title" lines={["This page is", "plugged in."]} />
            <p className="lede">Build a guitar sound, record the riff, find people to play it with. Resoniq runs in your browser, starting with these six strings.</p>
          </div>
          <div className="console" role="group" aria-label="Strings">
            <button type="button" className="key key-strings" data-live={sound.stringsOn || undefined} onClick={() => turnStrings(!sound.stringsOn)}><Icon name={sound.stringsOn ? "volume" : "mute"} size={18} /><span>{sound.stringsOn ? "Mute strings" : "Unmute strings"}</span></button>
            <div role="group" aria-label="Strum a chord" className="pads">
              {CHORD_NAMES.map((c) => <button key={c} type="button" className="pad" aria-pressed={sound.chord === c} aria-label={`${c}, strum ${c === "Em" ? "E minor" : `${c} major`}`} onClick={() => strum(c)}>{c}</button>)}
            </div>
            <PlayRiff />
          </div>
          <Next to="pedals">Follow the lead</Next>
        </div>
      </section>

      <section data-leg id="pedals" aria-labelledby="pedals-h" className="leg leg-bright">
        <div data-panel className="panel-pin">
          {pictures && <Still stop="pedals" />}
          <div className="copy">
            <Poster id="pedals-h" lines={["Step on", "something."]} />
            <p className="lede">Four of the {EFFECT_TYPES.length} pedals in the Amp Studio, wired in and working. Start the riff, then stomp.</p>
          </div>
          <div className="console" role="group" aria-label="Pedals">
            <PlayRiff />
            <div className="stomps">
              {PEDALS.map((t) => (
                <button key={t} type="button" className="stomp" aria-pressed={isOn(t)} onClick={() => stomp(t)} style={{ "--paint": EFFECT_DESIGNS[t].color } as CSSProperties}>
                  <span aria-hidden className="lamp" />
                  <span>{EFFECT_DESIGNS[t].name}<small>{EFFECT_DESIGNS[t].kind}</small></span>
                </button>
              ))}
            </div>
          </div>
          <Next to="amp">On to the amp</Next>
        </div>
      </section>

      <section data-leg id="amp" aria-labelledby="amp-h" className="leg">
        <div data-panel className="panel-pin">
          {pictures && <Still stop={`amp-${patch.amp.model}`} />}
          <div className="copy copy-row">
            <Poster id="amp-h" lines={["Turn it up."]} className="poster-short" />
            <p className="lede" aria-live="polite"><strong>{amp.name}.</strong> {amp.tagline}. One of {AMP_MODELS.length}, each with its own gain stages and tone controls.</p>
          </div>
          <div className="console" role="group" aria-label="Amp">
            <PlayRiff />
            <div role="radiogroup" aria-label="Amp" className="amps">
              {AMP_MODELS.map((m) => {
                const look = AMP_LOOKS[m];
                return (
                  <button key={m} type="button" role="radio" data-model={m} aria-checked={patch.amp.model === m} aria-label={AMP_DESIGNS[m].name} title={AMP_DESIGNS[m].name} onClick={() => edit("amp.model", (p) => withAmpModel(p, m))} className="amp-chip" style={{ background: look.tolex }}>
                    <span style={{ background: look.panel.background }} /><span style={{ background: look.grille.color }} />
                  </button>
                );
              })}
            </div>
            <div className="strips">
              <Slider label={amp.knobs[0].label} value={patch.amp.gain} onChange={(v) => setAmp("gain", v)} />
              <Slider label="Bass" value={patch.amp.bass} onChange={(v) => setAmp("bass", v)} />
              <Slider label={amp.knobs.find((k) => k.key === "treble")!.label} value={patch.amp.treble} onChange={(v) => setAmp("treble", v)} />
            </div>
          </div>
          <Next to="speaker">On to the speaker</Next>
        </div>
      </section>

      <section data-leg id="speaker" aria-labelledby="speaker-h" className="leg">
        <div data-panel className="panel-pin">
          {pictures && <Still stop="speaker" />}
          <div className="copy">
            <Poster id="speaker-h" lines={["Move", "the mic."]} className="poster-short" />
            <p className="lede">Bright at the centre of the cone, dark at the edge, and fuller the closer you get.</p>
          </div>
          <div className="console" role="group" aria-label="Microphone">
            <PlayRiff />
            <Slider label="Across" ends={["Centre", "Edge"]} value={patch.cab.micPosition} onChange={(v) => setCab({ micPosition: v })} />
            <Slider label="Back" ends={["Close", "Far"]} value={patch.cab.micDistance} onChange={(v) => setCab({ micDistance: v })} />
            <div role="radiogroup" aria-label="Microphone type" className="pads">
              {MICS.map((m) => <button key={m} type="button" role="radio" aria-checked={patch.cab.mic === m} className="pad pad-wide" onClick={() => setCab({ mic: m })}>{MIC_DESIGNS[m].name}</button>)}
            </div>
          </div>
          <Next to="rig">See the whole rig</Next>
        </div>
      </section>

      <section data-leg id="rig" aria-labelledby="rig-h" className="leg leg-last">
        <div data-panel className="panel-pin">
          {pictures && <Still stop="rig" />}
          <div className="copy">
            <Poster id="rig-h" lines={["That’s your", "sound."]} className="poster-side" />
            <ol className="path" aria-label="Your signal path">
              {signalPath(patch).map((s) => <li key={s}>{s}</li>)}
            </ol>
            <div className="mt-7 flex flex-wrap gap-3">
              <a href={`/studio${soundHash(patch)}`} className="cta">Open it in the Amp Studio</a>
              {!signedIn && <Link href="/signup" className="cta cta-line">Join free</Link>}
            </div>
            <p className="lede lede-small">It opens exactly as you left it. {signedIn ? "Save it there and it's in your tones." : "Playing is free and needs no account; saving it needs one."}</p>
          </div>
          <div className="console" role="group" aria-label="Listen"><PlayRiff /></div>
        </div>
      </section>
      <p role="status" className={error ? "journey-error" : "sr-only"}>{error}</p>
    </div>
  );
}
