"use client";

import { useEffect, useState } from "react";
import Icon from "@/components/icons/Icon";
import { ANALYSIS_STAGES, stageProgress, type AnalysisNotice, type StageEvent } from "@/lib/analysis-stages";

const GROUPS = [
  { id: "upload", label: "Upload" },
  { id: "decode", label: "Decode" },
  { id: "measure", label: "Measure" },
  { id: "infer", label: "Infer" },
  { id: "recipe", label: "Recipe" },
] as const;

const NOTICE: Record<AnalysisNotice["code"], string> = {
  waking: "The analysis engine was asleep or restarting. Waiting for it to come back, which usually takes under two minutes.",
  retrying: "The engine is back. Running your analysis again from the saved upload.",
};

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/** Seconds since this panel appeared, so a long wait visibly isn't a hang. */
function useElapsed() {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const started = Date.now();
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => clearInterval(timer);
  }, []);
  return seconds;
}

/**
 * Progress driven by the stages python-engine actually reports; nothing here is
 * simulated. With no stage info (the job is running in another tab and this
 * page is only polling), it says so instead of inventing progress.
 */
export default function AnalysisProgress({ stage, notice = null }: { stage: StageEvent | null; notice?: AnalysisNotice | null }) {
  const elapsed = useElapsed();
  const current = stage ? ANALYSIS_STAGES.findIndex((s) => s.id === stage.stage) : -1;
  const progress = stage ? stageProgress(stage.index, stage.total) : 0;
  const activeGroup = current >= 0 ? ANALYSIS_STAGES[current].group : stage ? "decode" : null;
  const groupIndex = activeGroup ? GROUPS.findIndex((g) => g.id === activeGroup) : 0;
  const measureSteps = ANALYSIS_STAGES.filter((s) => s.group === "measure");
  const label = current >= 0 ? ANALYSIS_STAGES[current].label : stage?.stage ?? "Waiting for the engine";

  // Upload is already done when this shows, so the bar starts one segment in.
  const fill = stage ? (1 + progress * (GROUPS.length - 1)) / GROUPS.length : 1 / GROUPS.length;

  return (
    <section aria-label="Analysis" className="max-w-2xl font-body">
      <p role="status" aria-live="polite" className="text-lg">
        {notice && !stage ? NOTICE[notice.code] : stage ? `${label}…` : "This song is being analyzed in another tab or an earlier request. This page updates when it's done."}
      </p>
      <div role="progressbar" aria-label="Analysis progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={stage ? Math.round(progress * 100) : undefined} aria-valuetext={label} className="mt-5 h-1 overflow-hidden rounded-sm bg-surface-3">
        <div className="h-full origin-left bg-ink transition-transform duration-300 ease-out motion-reduce:transition-none" style={{ transform: `scaleX(${fill})` }} />
      </div>
      <ol className="mt-3 flex text-[13px]">
        {GROUPS.map((g, i) => {
          const done = i < groupIndex || (i === 0 && !!stage);
          const active = i === groupIndex && !!stage && i > 0;
          return <li key={g.id} aria-current={active ? "step" : undefined} className={`flex-1 ${active ? "font-semibold text-ink" : done ? "text-ink-dim" : "text-muted"}`}>{g.label}</li>;
        })}
      </ol>
      {/* What the engine is measuring right now. */}
      <ul className="mt-8 grid gap-x-8 gap-y-1.5 text-sm sm:grid-cols-2" aria-label="Measurements">
        {measureSteps.map((m) => {
          const idx = ANALYSIS_STAGES.findIndex((s) => s.id === m.id);
          const done = current > idx;
          return (
            <li key={m.id} className={`flex items-center gap-2 ${done ? "text-ink-dim" : current === idx ? "text-ink" : "text-muted"}`}>
              <span aria-hidden className="flex w-4 justify-center">{done ? <Icon name="check" size={16} /> : <span className={`h-1.5 w-1.5 rounded-full ${current === idx ? "bg-ink" : "bg-line-strong"}`} />}</span>{m.label}
            </li>
          );
        })}
      </ul>
      <p className="mt-8 text-sm text-muted">
        <span aria-label={`${elapsed} seconds elapsed`} className="tabular-nums">{clock(elapsed)}</span> so far. Your upload is saved privately, so you can leave and come back. Long recordings are measured on their loudest minute.
      </p>
    </section>
  );
}
