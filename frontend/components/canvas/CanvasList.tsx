"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Button, EmptyState, PageHeader, TimeAgo } from "@/components/app/ui";
import { errorMessage } from "@/lib/client-api";
import { canvasesQuery, useCreateCanvas } from "@/lib/queries/canvases";
import type { CanvasSummary } from "@/lib/canvas/service";

export default function CanvasList({ userId, initial }: { userId: string; initial: CanvasSummary[] }) {
  const router = useRouter();
  const list = useQuery({ ...canvasesQuery(userId), initialData: initial });
  const create = useCreateCanvas(userId);
  return (
    <>
      <PageHeader title="Songs" actions={<Button variant="primary" icon="plus" disabled={create.isPending} onClick={() => create.mutate({}, { onSuccess: (c) => router.push(`/write/${c.id}`) })}>{create.isPending ? "Creating…" : "New song"}</Button>}>
        Lyrics, chords and arrangement, private or written together in a project.
      </PageHeader>
      {create.error && <p role="alert" className="mb-4 font-body text-sm text-danger">{errorMessage(create.error)}</p>}
      {list.data.length === 0 ? (
        <EmptyState icon="edit" title="No songs yet">Start from a blank page or from a riff, shape the sections, and invite your band to write with you.</EmptyState>
      ) : (
        <ul className="rows border-y border-line">
          {list.data.map((c) => (
            <li key={c.id}>
              <Link href={`/write/${c.id}`} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-6 gap-y-0.5 py-3 font-body hover:bg-surface sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_7rem]">
                <span className="truncate font-semibold">{c.title}</span>
                <span className="text-sm text-ink-dim">{[c.key, `${c.sections} section${c.sections === 1 ? "" : "s"}`].filter(Boolean).join(", ")}</span>
                <span className="truncate text-sm text-muted">{c.project ? `In ${c.project.title ?? "a project"}` : "Private"}</span>
                <TimeAgo iso={c.updatedAt} className="text-[13px] text-muted sm:text-right" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
