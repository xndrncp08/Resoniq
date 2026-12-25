"use client";

import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/app/ui";
import { errorMessage } from "@/lib/client-api";
import { PROJECT_STAGES, STAGE_LABEL } from "@/lib/projects-shared";
import { projectQuery, useProjectStage } from "@/lib/queries/projects";

/** Where the project is, from first idea to release; any member moves it along. */
export default function StageStepper({ userId, projectId }: { userId: string; projectId: string }) {
  const p = useQuery(projectQuery(userId, projectId)).data;
  const change = useProjectStage(userId, projectId);
  if (!p) return null;
  const at = PROJECT_STAGES.indexOf(p.stage);
  return (
    <div className="font-body">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <ol className="flex min-w-0 flex-1 basis-80" aria-label="Project progress">
          {PROJECT_STAGES.map((s, i) => (
            <li key={s} className="min-w-0 flex-1">
              <button
                type="button"
                aria-current={s === p.stage ? "step" : undefined}
                onClick={() => change.mutate({ stage: s })}
                className={`h-10 w-full !min-w-0 truncate border-t-2 pr-1 text-left text-[13px] ${s === p.stage ? "border-copper font-semibold text-ink" : i < at ? "border-ink-dim text-ink-dim hover:text-ink" : "border-line text-muted hover:text-ink"}`}
              >
                {STAGE_LABEL[s]}
              </button>
            </li>
          ))}
        </ol>
        {p.completedAt ? (
          <span className="flex items-center gap-2 text-sm text-success">Finished <Button size="sm" onClick={() => change.mutate({ finished: false })}>Reopen</Button></span>
        ) : <Button size="sm" onClick={() => change.mutate({ stage: "RELEASED", finished: true })}>Mark finished</Button>}
      </div>
      {!p.stageSet && <p className="mt-1 text-[13px] text-muted">This is a guess from what&apos;s in the project. Pick the stage that fits.</p>}
      {change.error && <p role="alert" className="font-body text-sm text-danger">{errorMessage(change.error)}</p>}
    </div>
  );
}
