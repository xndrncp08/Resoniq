"use client";

import { useState, type CSSProperties } from "react";
import "@/components/practice/practice.css";
import Icon from "@/components/icons/Icon";
import { Button, IconButton } from "@/components/app/ui";
import { errorMessage } from "@/lib/client-api";
import { bestClean, MAX_BPM, MIN_BPM, nextRung, practiceDays, practiceOrder, tempoAfter } from "@/lib/practice";
import type { PassageView } from "@/lib/practice-ladder";
import { useCreatePassage, useDeletePassage, useDeleteTake, useLogTake, useUpdatePassage } from "@/lib/queries/practice";

const clampBpm = (v: number) => Math.max(MIN_BPM, Math.min(MAX_BPM, Math.round(v)));

/** Tempo over takes: filled rungs were clean, hollow ones not yet; the dashed line is the goal. */
function Ladder({ passage }: { passage: PassageView }) {
  const [hover, setHover] = useState<number | null>(null);
  const takes = passage.takes;
  const W = 320;
  const H = 120;
  const pad = { l: 34, r: 10, t: 10, b: 16 };
  const values = [passage.targetBpm, ...takes.map((t) => t.bpm)];
  const lo = Math.max(MIN_BPM, Math.floor((Math.min(...values) - 6) / 10) * 10);
  const hi = Math.min(MAX_BPM, Math.ceil((Math.max(...values) + 6) / 10) * 10);
  const x = (i: number) => pad.l + (takes.length < 2 ? (W - pad.l - pad.r) / 2 : (i / (takes.length - 1)) * (W - pad.l - pad.r));
  const y = (bpm: number) => pad.t + (1 - (bpm - lo) / Math.max(1, hi - lo)) * (H - pad.t - pad.b);
  const shown = hover === null ? null : takes[hover];
  return (
    <figure className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full overflow-visible" role="img" aria-label={`${takes.length} takes logged; target ${passage.targetBpm} BPM; best clean ${bestClean(takes) ?? "none yet"}.`}>
        {[lo, hi].map((v) => (
          <g key={v}>
            <line x1={pad.l} x2={W - pad.r} y1={y(v)} y2={y(v)} stroke="var(--color-line)" strokeWidth={1} />
            <text x={pad.l - 6} y={y(v)} textAnchor="end" dominantBaseline="middle" className="fill-muted tabular-nums text-xs">{v}</text>
          </g>
        ))}
        <line x1={pad.l} x2={W - pad.r} y1={y(passage.targetBpm)} y2={y(passage.targetBpm)} stroke="var(--color-muted)" strokeWidth={1.5} strokeDasharray="4 4" />
        <text x={W - pad.r} y={y(passage.targetBpm) - 5} textAnchor="end" className="fill-ink-dim tabular-nums text-xs">target {passage.targetBpm}</text>
        {takes.length > 1 && <polyline points={takes.map((t, i) => `${x(i)},${y(t.bpm)}`).join(" ")} fill="none" stroke="var(--color-line-strong)" strokeWidth={2} strokeLinejoin="round" />}
        {takes.map((t, i) => (
          <g key={t.id} onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)}>
            <circle cx={x(i)} cy={y(t.bpm)} r={12} fill="transparent" />
            <circle cx={x(i)} cy={y(t.bpm)} r={hover === i ? 5.5 : 4.5} fill={t.clean ? "var(--color-ink)" : "var(--color-bg)"} stroke="var(--color-ink)" strokeWidth={2} />
          </g>
        ))}
        {!takes.length && <text x={W / 2} y={H / 2 + 12} textAnchor="middle" className="fill-muted font-body text-xs">Your first take starts the ladder</text>}
      </svg>
      {shown && (
        <figcaption className="pointer-events-none absolute -top-1 right-0 rounded bg-surface-3 px-2.5 py-1 text-xs tabular-nums text-ink">
          {shown.bpm} BPM, {shown.clean ? "clean" : "not yet"}, {new Date(shown.createdAt).toLocaleDateString()}
        </figcaption>
      )}
      <table className="sr-only">
        <caption>Takes for {passage.title}</caption>
        <thead><tr><th>Date</th><th>Tempo</th><th>Result</th></tr></thead>
        <tbody>{takes.map((t) => <tr key={t.id}><td>{new Date(t.createdAt).toLocaleDateString()}</td><td>{t.bpm} BPM</td><td>{t.clean ? "Clean" : "Not yet"}</td></tr>)}</tbody>
      </table>
    </figure>
  );
}

const up = (v: number) => ({ "--up": v }) as CSSProperties;

/** The climb from a passage's first tempo to its target, one bar per step: lit when it's been played clean, outlined where to go next. */
export function Rungs({ passage }: { passage: Pick<PassageView, "takes" | "targetBpm"> }) {
  const best = bestClean(passage.takes) ?? 0;
  const next = nextRung(passage.takes, passage.targetBpm);
  const from = Math.min(nextRung([], passage.targetBpm), best || MAX_BPM);
  const steps = Math.max(4, Math.min(16, Math.round((passage.targetBpm - from) / 4) + 1));
  const tempos = Array.from({ length: steps }, (_, i) => Math.round(from + ((passage.targetBpm - from) * i) / (steps - 1)));
  const at = best >= passage.targetBpm ? -1 : tempos.findIndex((t) => t > best && t >= Math.min(next, passage.targetBpm) - 2);
  return (
    <div className="rungs" role="progressbar" aria-label="Clean tempo against the target" aria-valuemin={0} aria-valuemax={passage.targetBpm} aria-valuenow={Math.min(best, passage.targetBpm)}>
      {tempos.map((t, i) => <span key={i} style={up((i + 1) / steps)} data-lit={t <= best || undefined} data-next={i === at || undefined} />)}
    </div>
  );
}

const progress = (p: PassageView) => {
  const best = bestClean(p.takes);
  return `${best ? `Clean at ${best}` : "No clean take yet"}, aiming for ${p.targetBpm} BPM`;
};

/** The passage being practised, on the metronome: say how the last take went and the click moves with you. */
export function OnTheStand({ passage, userId, bpm, setBpm, onDone }: { passage: PassageView; userId: string; bpm: number; setBpm: (bpm: number) => void; onDone: () => void }) {
  const log = useLogTake(userId);
  const undo = useDeleteTake(userId);
  const update = useUpdatePassage(userId);
  const [said, setSaid] = useState("");
  const last = passage.takes.at(-1);
  const reached = (bestClean(passage.takes) ?? 0) >= passage.targetBpm;
  const error = [log, undo, update].find((m) => m.error)?.error;

  function took(clean: boolean) {
    const take = { bpm, clean };
    const next = tempoAfter(passage.takes, take, passage.targetBpm);
    log.mutate({ passageId: passage.id, ...take });
    setBpm(next);
    setSaid(clean ? (next > bpm ? `Clean at ${bpm}. Now ${next}.` : `Clean at ${bpm}, your target.`) : next < bpm ? `Back to ${next} for a moment.` : `Again at ${bpm}.`);
  }

  return (
    <div className="on-stand" role="group" aria-label={`Practising ${passage.title}`}>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="head break-words">{passage.title}</h3>
          <p className="mt-0.5 text-sm tabular-nums">{progress(passage)}</p>
        </div>
        <button type="button" onClick={onDone} aria-label="Put this passage away" className="tap-clean -mr-2 -mt-1.5 grid size-11 shrink-0 place-items-center rounded-md hover:bg-white/15"><Icon name="close" size={18} /></button>
      </div>
      <div className="mt-3"><Rungs passage={passage} /></div>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <button type="button" disabled={log.isPending} onClick={() => took(true)} className="tap-clean flex h-14 items-center justify-center gap-2 rounded-lg bg-[#4fd3b8] text-base font-bold text-black transition-transform active:scale-[0.97]"><Icon name="check" size={20} /> Clean</button>
        <button type="button" disabled={log.isPending} onClick={() => took(false)} className="tap-clean h-14 rounded-lg bg-white/20 text-base font-bold transition-transform active:scale-[0.97]">Not yet</button>
      </div>
      <div className="mt-2 flex min-h-9 flex-wrap items-center gap-x-3 text-sm">
        <p role="status" className="mr-auto tabular-nums">{said || "How was that take?"}</p>
        {reached && <button type="button" className="tap-clean h-9 rounded-md px-2 font-bold underline underline-offset-4" onClick={() => { const targetBpm = clampBpm(passage.targetBpm + 10); update.mutate({ id: passage.id, targetBpm }); setBpm(Math.min(targetBpm, clampBpm(bpm + 4))); setSaid(`Now aiming for ${targetBpm}.`); }}>Aim for {clampBpm(passage.targetBpm + 10)}</button>}
        {said && last && !last.id.startsWith("pending-") && <button type="button" className="tap-clean h-9 rounded-md px-2 font-bold underline underline-offset-4" aria-label={`Undo last take, ${last.bpm} BPM`} onClick={() => { undo.mutate(last.id); setBpm(last.bpm); setSaid("Take removed."); }}>Undo</button>}
      </div>
      {error && <p role="alert" className="mt-1 text-sm font-bold">{errorMessage(error)}</p>}
    </div>
  );
}

function PassageRow({ passage, userId, due, active, first, onPractise }: { passage: PassageView; userId: string; due: boolean; active: boolean; first: boolean; onPractise: () => void }) {
  const update = useUpdatePassage(userId);
  const remove = useDeletePassage(userId);
  const [confirming, setConfirming] = useState(false);
  const rung = nextRung(passage.takes, passage.targetBpm);
  const error = update.error ?? remove.error;
  return (
    <li className="py-4 font-body">
      <div className="grid items-center gap-x-6 gap-y-3 sm:grid-cols-[minmax(0,1fr)_minmax(6rem,9rem)_11rem]">
        <div className="min-w-0">
          <h3 className="name truncate">{passage.title}</h3>
          <p className="mt-0.5 text-sm tabular-nums text-muted">{progress(passage)}{!due && ". Done for now"}</p>
        </div>
        <Rungs passage={passage} />
        <Button variant={first && !active ? "primary" : "secondary"} icon="play" onClick={onPractise} disabled={active} className="w-full">{active ? "Practising" : `Practise at ${rung}`}</Button>
      </div>
      <details className="mt-2 text-sm">
        <summary className="inline-block cursor-pointer py-1 text-[13px] text-muted hover:text-ink">{passage.takes.length ? `${passage.takes.length} take${passage.takes.length === 1 ? "" : "s"}` : "Options"}</summary>
        <div className="grid gap-4 pt-3 sm:grid-cols-[minmax(0,26rem)_auto] sm:items-end">
          <Ladder passage={passage} />
          <div className="flex flex-wrap items-end gap-2">
            <label><span className="label-engraved">Target BPM</span>
              <input key={passage.targetBpm} type="number" inputMode="numeric" min={MIN_BPM} max={MAX_BPM} defaultValue={passage.targetBpm} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} onBlur={(e) => { const targetBpm = clampBpm(e.target.valueAsNumber || passage.targetBpm); e.target.value = String(targetBpm); if (targetBpm !== passage.targetBpm) update.mutate({ id: passage.id, targetBpm }); }} className="panel-inset mt-1.5 block h-10 w-24 rounded-md px-3 tabular-nums text-ink" />
            </label>
            {confirming ? (
              <><Button variant="danger" onClick={() => remove.mutate(passage.id)}>Remove it and its takes</Button><Button variant="ghost" onClick={() => setConfirming(false)}>Keep</Button></>
            ) : <IconButton icon="trash" label={`Remove ${passage.title}`} onClick={() => setConfirming(true)} />}
          </div>
        </div>
      </details>
      {error && <p role="alert" className="mt-2 text-sm text-danger">{errorMessage(error)}</p>}
    </li>
  );
}

export function NewPassage({ userId, first, title: startTitle = "", bpm, onAdded }: { userId: string; first: boolean; title?: string; bpm?: number; onAdded: (passage: PassageView) => void }) {
  const create = useCreatePassage(userId);
  const [title, setTitle] = useState(startTitle);
  const [target, setTarget] = useState(String(clampBpm(bpm ?? 120)));
  return (
    <form
      className="flex flex-wrap items-end gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        create.mutate({ title, targetBpm: clampBpm(Number(target) || 120) }, { onSuccess: (passage) => { setTitle(""); onAdded(passage); } });
      }}
    >
      <label className="min-w-[14rem] flex-1">
        <span className="label-engraved">{first ? "What are you working up?" : "Another passage"}</span>
        <input value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={120} placeholder="Solo, bars 9–16" className="panel-inset mt-2 h-11 w-full rounded-md px-3 font-body text-sm text-ink placeholder:text-muted" />
      </label>
      <label className="w-28">
        <span className="label-engraved">Target BPM</span>
        <input type="number" inputMode="numeric" min={MIN_BPM} max={MAX_BPM} value={target} onChange={(e) => setTarget(e.target.value)} className="panel-inset mt-2 h-11 w-full rounded-md px-3 tabular-nums text-sm text-ink" />
      </label>
      <Button type="submit" variant={first || startTitle ? "primary" : "secondary"} icon="plus" disabled={create.isPending} className="h-11">{create.isPending ? "Adding…" : "Add passage"}</Button>
      {create.error && <p role="alert" className="w-full font-body text-sm text-danger">{errorMessage(create.error)}</p>}
    </form>
  );
}

/** Takes on each of the last fourteen days. Counts what was played; an empty day is just an empty day. */
function Fortnight({ passages }: { passages: PassageView[] }) {
  const days = practiceDays(passages);
  const week = days.slice(-7);
  const total = week.reduce((n, d) => n + d.takes, 0);
  const played = week.filter((d) => d.takes).length;
  const most = Math.max(1, ...days.map((d) => d.takes));
  if (!days.some((d) => d.takes)) return null;
  return (
    <figure className="w-full font-body sm:max-w-sm">
      <figcaption className="mb-2 text-sm text-ink-dim">{total ? <><span className="font-bold text-ink">{total} take{total === 1 ? "" : "s"}</span> on {played} day{played === 1 ? "" : "s"} in the last week</> : "Nothing logged in the last week"}</figcaption>
      <ol className="fortnight">
        {days.map(({ date, takes }) => (
          <li key={date.toDateString()} data-played={takes ? true : undefined} style={up(takes / most)}>
            <i aria-hidden /><span aria-hidden>{date.toLocaleDateString(undefined, { weekday: "narrow" })}</span>
            <span data-tip aria-hidden>{date.toLocaleDateString(undefined, { month: "short", day: "numeric" })}, {takes || "no"} take{takes === 1 ? "" : "s"}</span>
            <span className="sr-only">{date.toLocaleDateString()}: {takes} takes</span>
          </li>
        ))}
      </ol>
    </figure>
  );
}

/**
 * Passages being worked up to speed, in the order they're worth playing: what
 * hasn't been touched longest comes first, and what's done today drops down.
 */
export default function TempoLadder({ passages, userId, activeId, onPractise }: { passages: PassageView[]; userId: string; activeId: string | null; onPractise: (passage: PassageView) => void }) {
  const order = practiceOrder(passages);
  return (
    <>
      <Fortnight passages={passages} />
      <ul className="rows my-6 border-y border-line">
        {order.map(({ passage, due }, i) => <PassageRow key={passage.id} passage={passage} userId={userId} due={due} first={i === 0} active={passage.id === activeId} onPractise={() => onPractise(passage)} />)}
      </ul>
    </>
  );
}
