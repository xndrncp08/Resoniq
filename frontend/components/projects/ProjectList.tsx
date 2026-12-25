"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Avatar, EmptyState, TimeAgo } from "@/components/app/ui";
import { PROJECT_STAGES, STAGE_LABEL } from "@/lib/projects-shared";
import { projectsQuery } from "@/lib/queries/projects";
import type { ProjectView } from "@/lib/projects";

export default function ProjectList({ userId, initial }: { userId: string; initial: ProjectView[] }) {
  const list = useQuery({ ...projectsQuery(userId), initialData: initial }).data;
  if (!list.length) return <EmptyState icon="users" title="No projects yet">Start one from a riff, or accept a collaboration invite. Projects gather the riffs, songs and listening sessions you make together.</EmptyState>;
  const groups = [["In progress", list.filter((p) => !p.completedAt)], ["Finished", list.filter((p) => p.completedAt)]] as const;
  return (
    <div className="space-y-10">
      {groups.map(([title, items]) => items.length > 0 && (
        <section key={title} aria-label={title}>
          <h2 className="font-display text-lg font-semibold">{title}</h2>
          <ul className="rows mt-2 border-y border-line">
            {items.map((p) => {
              const at = PROJECT_STAGES.indexOf(p.stage);
              const count = (n: number, word: string) => n > 0 && `${n} ${word}${n === 1 ? "" : "s"}`;
              return (
                <li key={p.id}>
                  <Link href={`/messages/${p.id}`} className="grid items-center gap-x-6 gap-y-2 py-3 font-body hover:bg-surface sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto_6rem]">
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">{p.title ?? "Untitled project"}</span>
                      <span className="block truncate text-[13px] text-muted">{[count(p.counts.riffs, "riff"), count(p.counts.takes, "take"), count(p.counts.songs, "song"), p.counts.published ? `${p.counts.published} released` : "", p.counts.openRooms ? `${p.counts.openRooms} listening now` : ""].filter(Boolean).join(", ") || "Nothing added yet"}</span>
                    </span>
                    <span role="img" aria-label={`Stage ${at + 1} of ${PROJECT_STAGES.length}: ${STAGE_LABEL[p.stage]}${p.stageSet ? "" : " (suggested)"}`}>
                      <span className="block text-[13px]">{p.completedAt ? "Finished" : STAGE_LABEL[p.stage]}</span>
                      <span className="mt-1.5 flex gap-0.5">{PROJECT_STAGES.map((s, i) => <span key={s} className={`h-1 flex-1 ${i <= at ? "bg-ink-dim" : "bg-surface-3"}`} />)}</span>
                    </span>
                    <span className="flex -space-x-2">{p.members.slice(0, 5).map((m) => <Avatar key={m.id} user={m} size={26} className="ring-2 ring-bg" />)}</span>
                    <TimeAgo iso={p.lastActivity} className="text-[13px] text-muted sm:text-right" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
