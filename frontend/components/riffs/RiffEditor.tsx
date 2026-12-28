"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { conversationKeys } from "@/lib/queries/conversations";
import type { RiffStage } from "@prisma/client";
import Icon from "@/components/icons/Icon";
import { Button, IconButton, LinkButton, lengthOf } from "@/components/app/ui";
import { useUnsavedChanges } from "@/components/app/UnsavedChanges";
import { api, errorMessage } from "@/lib/client-api";
import { presetsQuery } from "@/lib/queries/studio";
import { riffQuery, useDeleteRiff, useDeleteTake, useRenameTake, useSaveRiff, useUploadTake, type TakeUpload } from "@/lib/queries/riffs";
import { extForMime } from "@/lib/riffs/mime";
import { usePreferences } from "@/lib/stores/preferences";
import { SONG_KEYS } from "@/lib/setlists";
import type { RiffView } from "@/lib/riffs/service";
import Recorder from "@/components/riffs/Recorder";
import PublishDialog from "@/components/social/PublishDialog";
import TakePlayer, { TakeCompare } from "@/components/riffs/TakePlayer";
import { formatTime, SeekProvider, TimeLink } from "@/components/media/seek";
import { STAGE_LABEL } from "@/components/riffs/RiffList";

type Draft = { title: string; notes: string; tags: string; key: string; bpm: string; stage: RiffStage; toneId: string };
const draftOf = (r: RiffView): Draft => ({ title: r.title, notes: r.notes ?? "", tags: r.tags.join(", "), key: r.key ?? "", bpm: r.bpm ? String(r.bpm) : "", stage: r.stage, toneId: r.tone?.id ?? "" });
const input = "panel-inset h-10 w-full rounded-md px-3 font-body text-[15px]";

export default function RiffEditor({ userId, initial }: { userId: string; initial: RiffView }) {
  const router = useRouter();
  const client = useQueryClient();
  const setMetronome = usePreferences((p) => p.setMetronome);
  const record = useSearchParams().get("record") === "1";
  const riff = useQuery({ ...riffQuery(userId, initial.id), initialData: initial }).data;
  const tones = useQuery({ ...presetsQuery(userId), enabled: riff.canEdit });
  const save = useSaveRiff(userId, riff.id);
  const remove = useDeleteRiff(userId);
  const upload = useUploadTake(userId, riff.id);
  const delTake = useDeleteTake(userId, riff.id);
  const rename = useRenameTake(userId, riff.id);
  const [draft, setDraft] = useState(() => draftOf(initial));
  const [progress, setProgress] = useState<number | null>(null);
  const [compare, setCompare] = useState<string[]>([]);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [publishing, setPublishing] = useState<string | null>(null);
  const [projectError, setProjectError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  const body = () => ({ title: draft.title, notes: draft.notes || null, tags: draft.tags.split(",").map((t) => t.trim()).filter(Boolean), key: draft.key || null, bpm: draft.bpm ? Number(draft.bpm) : null, stage: draft.stage, toneId: draft.toneId || null });
  const dirty = riff.canEdit && JSON.stringify(draft) !== JSON.stringify(draftOf(riff));
  // The server tidies some fields (tags become lowercase-with-dashes): adopt its version after a save.
  useUnsavedChanges({ dirty, label: "this riff", save: () => save.mutateAsync(body()).then((saved) => setDraft(draftOf(saved))) });
  // Until it's uploaded, the only copy of a take is in this tab: a failed or cancelled upload keeps it, and leaving asks first.
  const unsent = upload.isError ? upload.variables.take : null;
  useUnsavedChanges({ dirty: upload.isPending || !!unsent, label: "your take" });
  function send(take: TakeUpload) {
    abort.current = new AbortController();
    setProgress(0);
    upload.mutate({ take, onProgress: setProgress, signal: abort.current.signal }, { onSettled: () => setProgress(null) });
  }
  function saveToDevice(take: TakeUpload) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(take.blob);
    a.download = `${riff.title} - ${take.label}.${extForMime(take.blob.type) ?? "audio"}`.replace(/[\\/:*?"<>|]+/g, " ");
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  const set = (p: Partial<Draft>) => setDraft((d) => ({ ...d, ...p }));
  const takes = [...riff.allTakes].reverse();
  const pair = compare.length === 2 ? compare.map((id) => riff.allTakes.find((t) => t.id === id)!).filter(Boolean) : [];

  async function startProject() {
    setProjectError(null);
    try {
      const { projectId } = await api<{ projectId: string }>(`/api/riffs/${riff.id}/project`, { method: "POST" });
      void client.invalidateQueries({ queryKey: conversationKeys.all(userId) });
      router.push(`/messages/${projectId}`);
    } catch (err) {
      setProjectError(errorMessage(err));
    }
  }

  return (
    <div className="space-y-6">
      {riff.canEdit && <h1 className="sr-only">Edit riff</h1>}
      <header className="flex flex-wrap items-start gap-3">
        {riff.canEdit ? (
          <label className="min-w-0 flex-1 max-sm:basis-full"><span className="sr-only">Riff name</span><input value={draft.title} onChange={(e) => set({ title: e.target.value })} maxLength={120} className="w-full bg-transparent head !text-[2.25rem]" /></label>
        ) : (
          <div className="min-w-0 flex-1"><h1 className="title" style={lengthOf(riff.title)}>{riff.title}</h1><p className="font-body text-sm text-muted">Shared by @{riff.owner?.handle} through {riff.project ? <Link href={`/messages/${riff.project.id}`} className="link">{riff.project.title}</Link> : "a project"}. You can listen; only they can edit.</p></div>
        )}
        {riff.canEdit && (
          <div className="flex flex-wrap items-center gap-2">
            <span aria-live="polite" className={`font-body text-sm ${dirty ? "text-amber" : "text-muted"}`}>{save.isPending ? "Saving…" : dirty ? "Unsaved" : "Saved"}</span>
            <Button variant="primary" icon="check" onClick={() => save.mutate(body(), { onSuccess: (saved) => setDraft(draftOf(saved)) })} disabled={!dirty || save.isPending || !draft.title.trim()}>Save</Button>
            <IconButton icon={riff.pinned ? "bookmark-filled" : "bookmark"} label={riff.pinned ? "Unpin" : "Pin to the top"} onClick={() => save.mutate({ pinned: !riff.pinned })} />
          </div>
        )}
      </header>
      {save.error && <p role="alert" className="font-body text-sm text-danger">{errorMessage(save.error)} Your edits are still here.</p>}

      <div className="grid gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,1fr)_320px]">
      <section aria-labelledby="takes-h" className="min-w-0 space-y-4">
        <h2 id="takes-h" className="head">Takes <span className="font-body text-sm font-normal text-muted">{riff.allTakes.length}</span></h2>
        {riff.canEdit && (
          <>
            <Recorder
              busy={upload.isPending || !!unsent}
              onTake={(take) => send({ ...take, label: riff.allTakes.length ? `Take ${riff.allTakes.length + 1}` : "First idea" })}
            />
            {record && riff.allTakes.length === 0 && !upload.isPending && <p className="font-body text-[13px] text-muted">New riff: press Record and play the idea.</p>}
            {progress !== null && (
              <div className="flex items-center gap-3 font-body text-sm" role="status">
                <span className="h-1.5 flex-1 overflow-hidden rounded-sm bg-bg-0"><span className="block h-full bg-ink-dim transition-[width]" style={{ width: `${Math.round(progress * 100)}%` }} /></span>
                Uploading {Math.round(progress * 100)}%
                <Button size="sm" variant="ghost" onClick={() => abort.current?.abort()}>Cancel</Button>
              </div>
            )}
            {unsent && (
              <div className="flex flex-wrap items-center gap-2">
                <p role="alert" className="basis-full font-body text-sm text-amber">{upload.error instanceof DOMException ? "Upload cancelled." : errorMessage(upload.error)} Your take is still here.</p>
                <Button size="sm" variant="primary" onClick={() => send(unsent)}>Try again</Button>
                <Button size="sm" icon="download" onClick={() => saveToDevice(unsent)}>Save to this device</Button>
                <Button size="sm" variant="ghost" onClick={() => upload.reset()}>Discard take</Button>
              </div>
            )}
          </>
        )}
        {pair.length === 2 && <TakeCompare a={pair[0]} b={pair[1]} />}
        {takes.length === 0 ? (
          <p className="font-body text-sm text-muted">No takes yet.</p>
        ) : (
          <ol className="rows border-y border-line">
            {takes.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3">
                <SeekProvider>
                <div className="flex min-w-full flex-1 sm:min-w-0"><TakePlayer take={t} title={t.label ?? "take"} /></div>
                <div className="flex items-center gap-1">
                  {riff.canEdit ? (
                    <input aria-label="Take label" defaultValue={t.label ?? ""} maxLength={80} placeholder="Label" onBlur={(e) => e.target.value.trim() !== (t.label ?? "") && rename.mutate({ takeId: t.id, label: e.target.value.trim() || null })} className="h-9 w-32 rounded-md bg-transparent px-2 font-body text-sm hover:bg-surface focus:bg-bg-0" />
                  ) : <span className="font-body text-sm text-muted">{t.label}</span>}
                  <label className="flex items-center gap-1.5 px-1 font-body text-[13px] text-muted" title="Compare two takes">
                    <input type="checkbox" checked={compare.includes(t.id)} onChange={(e) => setCompare((c) => (e.target.checked ? [...c.slice(-1), t.id] : c.filter((x) => x !== t.id)))} /> A/B
                  </label>
                  <a href={t.src} download className="flex h-9 w-9 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-ink" aria-label={`Download ${t.label ?? "take"}`}><Icon name="download" size={16} /></a>
                  {riff.canEdit && <IconButton icon="share" label={`Publish ${t.label ?? "take"}`} onClick={() => setPublishing(t.id)} size={34} />}
                  {riff.canEdit && <IconButton icon="trash" label={`Delete ${t.label ?? "take"}`} onClick={() => delTake.mutate(t.id)} size={34} />}
                </div>
                {riff.feedback[t.id]?.length ? (
                  <details className="basis-full font-body text-sm">
                    <summary className="cursor-pointer text-[13px] text-muted hover:text-ink">{riff.feedback[t.id].length} note{riff.feedback[t.id].length === 1 ? "" : "s"} from listening sessions</summary>
                    <ul className="mt-2 space-y-1">
                      {riff.feedback[t.id].map((f) => <li key={f.id} className="flex items-baseline gap-2"><TimeLink seconds={f.atSec} label={formatTime(f.atSec)} /><span className="text-ink-dim">{f.emoji ?? f.body}</span><span className="text-[13px] text-muted">@{f.author}</span></li>)}
                    </ul>
                  </details>
                ) : null}
                </SeekProvider>
              </li>
            ))}
          </ol>
        )}
        {delTake.error && <p role="alert" className="font-body text-sm text-danger">{errorMessage(delTake.error)} The take is back.</p>}
        {rename.error && <p role="alert" className="font-body text-sm text-danger">{errorMessage(rename.error)} The label wasn&apos;t saved.</p>}
      </section>

        <aside aria-label="About this riff" className="space-y-8 font-body">
          <section aria-labelledby="dev-h" className="grid grid-cols-2 gap-3">
            <h2 id="dev-h" className="sr-only">Details</h2>
            <label><span className="label-engraved">Key</span><select disabled={!riff.canEdit} value={draft.key} onChange={(e) => set({ key: e.target.value })} className={`${input} mt-1.5`}><option value="">None</option>{SONG_KEYS.map((k) => <option key={k}>{k}</option>)}</select></label>
            <label><span className="label-engraved">BPM</span><input disabled={!riff.canEdit} type="number" min={20} max={300} value={draft.bpm} onChange={(e) => set({ bpm: e.target.value })} className={`${input} mt-1.5`} /></label>
            <label className="col-span-2"><span className="label-engraved">Stage</span><select disabled={!riff.canEdit} value={draft.stage} onChange={(e) => set({ stage: e.target.value as RiffStage })} className={`${input} mt-1.5`}>{(Object.keys(STAGE_LABEL) as RiffStage[]).map((s) => <option key={s} value={s}>{STAGE_LABEL[s]}</option>)}</select></label>
            <label className="col-span-2"><span className="label-engraved">Tags</span><input disabled={!riff.canEdit} value={draft.tags} onChange={(e) => set({ tags: e.target.value })} placeholder="verse, drop-d" className={`${input} mt-1.5`} /></label>
            <label className="col-span-2">
              <span className="label-engraved">Tone</span>
              {riff.canEdit ? (
                <select value={draft.toneId} onChange={(e) => set({ toneId: e.target.value })} className={`${input} mt-1.5`}>
                  <option value="">No tone</option>
                  {draft.toneId && !tones.data?.some((t) => t.id === draft.toneId) && <option value={draft.toneId}>{riff.tone?.name ?? "Linked tone"}</option>}
                  {tones.data?.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              ) : <p className="mt-1.5 text-sm">{riff.tone?.name ?? "No tone"}</p>}
            </label>
            <label className="col-span-2"><span className="label-engraved">Notes</span><textarea disabled={!riff.canEdit} value={draft.notes} onChange={(e) => set({ notes: e.target.value })} maxLength={4000} rows={4} placeholder="Where it could go, what to try next" className="panel-inset mt-1.5 w-full rounded-md p-3 text-[15px]" /></label>
          </section>

          <section aria-labelledby="next-h">
            <h2 id="next-h" className="head">Take it further</h2>
            <div className="mt-3 flex flex-col items-stretch gap-2">
              <Button icon="edit" onClick={async () => { try { const { canvas } = await api<{ canvas: { id: string } }>("/api/canvases", { body: { fromRiffId: riff.id } }); router.push(`/write/${canvas.id}`); } catch (err) { setProjectError(errorMessage(err)); } }}>Write a song from it</Button>
              {riff.tone && <LinkButton href={`/studio?tone=${riff.tone.id}`} icon="amp">Open its tone in Studio</LinkButton>}
              {riff.bpm && <LinkButton href="/practice" onClick={() => setMetronome({ bpm: riff.bpm! })} icon="clock">Practice at {riff.bpm} BPM</LinkButton>}
              {riff.canEdit && (riff.project ? <LinkButton href={`/messages/${riff.project.id}`} icon="users">Open the project</LinkButton> : <Button icon="users" onClick={startProject}>Start a project</Button>)}
            </div>
            {riff.canEdit && <p className="mt-2 text-[13px] text-muted">{riff.project ? "Everyone in the project can listen to every take here." : "Private to you. People you add to a project can listen to its takes."}</p>}
            {projectError && <p role="alert" className="mt-2 text-sm text-danger">{projectError}</p>}
          </section>

          {riff.canEdit && (confirmDelete ? (
            <div className="text-sm">
              <p>Delete the riff and all its takes? This can&apos;t be undone.</p>
              <div className="mt-2 flex gap-2"><Button size="sm" onClick={() => setConfirmDelete(false)}>Keep it</Button><Button size="sm" variant="danger" onClick={() => remove.mutate(riff.id, { onSuccess: () => router.push("/riffs") })}>Delete</Button></div>
              {remove.error && <p role="alert" className="mt-2 text-danger">{errorMessage(remove.error)}</p>}
            </div>
          ) : <Button size="sm" variant="danger" className="-ml-3" onClick={() => setConfirmDelete(true)}>Delete riff</Button>)}
        </aside>
      </div>

      {publishing && <PublishDialog open onClose={() => setPublishing(null)} userId={userId} title={riff.title} projectId={riff.project?.id ?? null} source={{ takeId: publishing }} />}
    </div>
  );
}
