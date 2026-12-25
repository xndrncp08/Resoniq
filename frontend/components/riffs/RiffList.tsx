"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useDeferredValue, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { RiffStage } from "@prisma/client";
import Icon from "@/components/icons/Icon";
import { Button, EmptyState, Spinner, PageHeader } from "@/components/app/ui";
import { errorMessage } from "@/lib/client-api";
import { riffsQuery, useCreateRiff } from "@/lib/queries/riffs";
import type { RiffSummary } from "@/lib/riffs/service";
import { Waveform } from "@/components/riffs/TakePlayer";

export const STAGE_LABEL: Record<RiffStage, string> = { IDEA: "Idea", DEVELOPING: "Developing", READY: "Ready", ARCHIVED: "Archived" };

export default function RiffList({ userId, initial }: { userId: string; initial: RiffSummary[] }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [stage, setStage] = useState<RiffStage | "">("");
  const [tag, setTag] = useState("");
  const query = useDeferredValue(q.trim());
  const filters = { ...(query && { q: query }), ...(stage && { stage }), ...(tag && { tag }) };
  const unfiltered = !query && !stage && !tag;
  const list = useQuery({ ...riffsQuery(userId, filters), placeholderData: keepPreviousData, ...(unfiltered && { initialData: initial }) });
  const create = useCreateRiff(userId);
  const tags = [...new Set((list.data ?? []).flatMap((r) => r.tags))].sort();

  return (
    <>
      <PageHeader title="Riffs" actions={
        <Button variant="primary" icon="plus" disabled={create.isPending} onClick={() => create.mutate({ title: `Idea ${new Date().toLocaleDateString(undefined, { day: "numeric", month: "short" })}` }, { onSuccess: (r) => router.push(`/riffs/${r.id}?record=1`) })}>
          {create.isPending ? "Creating…" : "New riff"}
        </Button>
      }>Every take of every idea. Private until you start a project or publish.</PageHeader>
      {create.error && <p role="alert" className="mb-4 font-body text-sm text-danger">{errorMessage(create.error)}</p>}
      <div className="mb-4 flex flex-wrap items-center gap-2 font-body">
        <label className="relative min-w-[10rem] flex-1 sm:max-w-xs"><span className="sr-only">Search riffs</span><Icon name="search" size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" /><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search titles and notes" className="panel-inset h-10 w-full rounded-md pl-9 pr-3 text-sm" /></label>
        <label><span className="sr-only">Stage</span>
          <select value={stage} onChange={(e) => setStage(e.target.value as RiffStage | "")} className="h-10 rounded-md px-3 text-sm">
            <option value="">All active</option>
            {(Object.keys(STAGE_LABEL) as RiffStage[]).map((s) => <option key={s} value={s}>{STAGE_LABEL[s]}</option>)}
          </select>
        </label>
        {tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by tag">
            {tags.map((t) => <button key={t} type="button" aria-pressed={tag === t} onClick={() => setTag(tag === t ? "" : t)} className="option">#{t}</button>)}
          </div>
        )}
      </div>
      {list.isPending ? <Spinner /> : list.isError ? (
        <div className="flex items-center gap-3"><p role="alert" className="font-body text-sm text-danger">{errorMessage(list.error)}</p><Button size="sm" onClick={() => list.refetch()}>Retry</Button></div>
      ) : list.data.length === 0 ? (
        unfiltered ? <EmptyState icon="mic" title="Your vault is empty">Catch the riff before it&apos;s gone: record a take on your phone or computer, tag it, and come back to develop it. Everything here is private.</EmptyState> : <p className="font-body text-sm text-muted">Nothing matches.</p>
      ) : (
        <ul className={`rows border-y border-line ${list.isPlaceholderData ? "opacity-60" : ""}`}>
          {list.data.map((r) => (
            <li key={r.id}>
              <Link href={`/riffs/${r.id}`} className="grid items-center gap-x-6 gap-y-2 py-3 font-body hover:bg-surface sm:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_7rem]">
                <span className="min-w-0">
                  <span className="name flex items-center gap-1.5">{r.pinned && <Icon name="bookmark-filled" size={14} className="shrink-0 text-muted" aria-label="Pinned" />}<span className="truncate">{r.title}</span></span>
                  <span className="block truncate text-[13px] tabular-nums text-muted">{[r.key, r.bpm && `${r.bpm} BPM`, `${r.takes} take${r.takes === 1 ? "" : "s"}`, r.shared && r.owner && `shared by @${r.owner.handle}`, ...r.tags.map((t) => `#${t}`)].filter(Boolean).join(", ")}</span>
                </span>
                <span className="flex min-w-0 text-signal">{r.lastTake && <Waveform peaks={r.lastTake.peaks} progress={0} label={`Latest take of ${r.title}`} />}</span>
                <span className="text-[13px] text-muted sm:text-right">{STAGE_LABEL[r.stage]}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
