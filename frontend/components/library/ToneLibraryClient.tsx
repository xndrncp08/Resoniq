"use client";

import { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import Icon from "@/components/icons/Icon";
import { Button, EmptyState, IconButton, LinkButton } from "@/components/app/ui";
import "@/components/tone/tile.css";
import { WORLDS } from "@/components/rig/worlds";
import ListenButton from "@/components/tone/ListenButton";
import { AmpPicture } from "@/components/tone/ToneTile";
import type { LibraryTone } from "@/lib/library";
import Feedback from "@/components/ui/Feedback";
import ShareDialog from "@/components/library/ShareDialog";
import { MAX_TONE_NAME_LENGTH } from "@/lib/tone-validation";

const FAVORITES = "Favorites";

export default function ToneLibraryClient({ initialTones }: { initialTones: LibraryTone[] }) {
  const [tones, setTones] = useState<LibraryTone[]>(initialTones);
  const [query, setQuery] = useState("");
  const [activeTags, setActiveTags] = useState<Set<string>>(new Set());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState("");
  const [sharing, setSharing] = useState<LibraryTone | null>(null);
  const [errorCount, setErrorCount] = useState(0);
  const [confirmingDeleteId, setConfirmingDeleteId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const closeShare = useCallback(() => setSharing(null), []);

  // Tags present in the library, most common first.
  const allTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of tones) for (const tag of t.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([tag]) => tag);
  }, [tones]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tones
      .filter((t) => {
        if (q && !`${t.title.toLowerCase()} ${t.search}`.includes(q)) return false;
        for (const tag of activeTags) {
          if (tag === FAVORITES ? !t.isFavorite : !t.tags.includes(tag)) return false;
        }
        return true;
      })
      // Same order as the server (favorites first, newest first), kept live as favorites change.
      .sort((a, b) => Number(b.isFavorite) - Number(a.isFavorite) || b.createdAt.localeCompare(a.createdAt));
  }, [tones, query, activeTags]);

  function toggleTag(tag: string) {
    setActiveTags((prev) => {
      const next = new Set(prev);
      if (next.has(tag)) next.delete(tag);
      else next.add(tag);
      return next;
    });
  }

  /** Optimistic update; rolls back and reports if the request fails. */
  async function mutate(id: string, patch: Partial<LibraryTone>, request: () => Promise<Response>, failure: string) {
    const before = tones;
    setTones((list) => list.map((t) => (t.id === id ? { ...t, ...patch } : t)));
    setError(null);
    try {
      if (!(await request()).ok) throw new Error();
    } catch {
      setTones(before);
      setError(failure);
      setErrorCount((n) => n + 1);
    }
  }

  function toggleFavorite(tone: LibraryTone) {
    const isFavorite = !tone.isFavorite;
    return mutate(
      tone.id,
      { isFavorite },
      () =>
        fetch(`/api/tones/${tone.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ favorite: isFavorite }),
        }),
      "Couldn't update favorite. Try again.",
    );
  }

  function commitRename(tone: LibraryTone) {
    setEditingId(null);
    const title = draftName.trim();
    if (!title || title === tone.title) return;
    return mutate(
      tone.id,
      { title },
      () =>
        fetch(`/api/tones/${tone.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: title }),
        }),
      "Couldn't rename. Try again.",
    );
  }

  async function remove(tone: LibraryTone) {
    setConfirmingDeleteId(null);
    const before = tones;
    setTones((list) => list.filter((t) => t.id !== tone.id));
    try {
      if (!(await fetch(`/api/tones/${tone.id}`, { method: "DELETE" })).ok) throw new Error();
    } catch {
      setTones(before);
      setError("Couldn't delete. Try again.");
      setErrorCount((n) => n + 1);
    }
  }

  return (
    <div className="font-body">
      {tones.length > 0 && (
        <div className="mb-5 space-y-3">
          <div className="relative max-w-sm">
            <Icon name="search" size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Name, amp, pedal or artist" aria-label="Search tones" className="panel-inset h-10 w-full rounded-md pl-9 pr-3 text-base sm:text-sm" />
          </div>
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by tag">
            {[FAVORITES, ...allTags].map((tag) => (
              <button key={tag} type="button" aria-pressed={activeTags.has(tag)} onClick={() => toggleTag(tag)} className="option">{tag === FAVORITES && <Icon name="star" size={16} />}{tag}</button>
            ))}
            {activeTags.size > 0 && <Button size="sm" variant="ghost" onClick={() => setActiveTags(new Set())}>Clear</Button>}
          </div>
        </div>
      )}

      {error && <Feedback tone="error" trigger={errorCount} className="mb-4 text-sm">{error}</Feedback>}
      <ShareDialog tone={sharing} onClose={closeShare} />

      {tones.length === 0 ? (
        <EmptyState icon="tone" title="Nothing made yet" action={<span className="flex flex-wrap justify-center gap-2"><LinkButton href="/studio" variant="primary">Open the Studio</LinkButton><LinkButton href="/analyze">Analyze a song</LinkButton></span>}>Save a sound from Amp Studio, or one worked out from a recording, and it shows up here.</EmptyState>
      ) : filtered.length === 0 ? (
        <p className="border-t border-line py-6 text-sm text-muted">No tones match your search and filters.</p>
      ) : (
        <ul className="rows border-y border-line">
          {filtered.map((tone) => (
            <li key={tone.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 md:flex-nowrap">
              <IconButton icon={tone.isFavorite ? "star-filled" : "star"} active={tone.isFavorite} label={tone.isFavorite ? "Remove from favorites" : "Add to favorites"} aria-pressed={tone.isFavorite} onClick={() => toggleFavorite(tone)} className="-ml-2.5" />
              <ListenButton id={tone.id} name={tone.title} patch={tone.patch} />
              <Link href={`/t/${tone.id}`} aria-hidden tabIndex={-1} className="thumb" style={{ background: WORLDS[tone.patch.amp.model] }}><AmpPicture model={tone.patch.amp.model} className="" /></Link>
              <div className="min-w-0 flex-1">
                {editingId === tone.id ? (
                  <input
                    autoFocus
                    aria-label="Tone name"
                    value={draftName}
                    maxLength={MAX_TONE_NAME_LENGTH}
                    onChange={(e) => setDraftName(e.target.value)}
                    onBlur={() => commitRename(tone)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") commitRename(tone);
                      if (e.key === "Escape") setEditingId(null);
                    }}
                    className="panel-inset h-9 w-full max-w-md rounded-md px-2 text-base sm:text-sm"
                  />
                ) : (
                  <Link href={`/t/${tone.id}`} className="name block truncate hover:underline">{tone.title}</Link>
                )}
                <p className="truncate text-[13px] text-muted">{[tone.artist, ...tone.tags.filter((t) => t !== tone.chain)].filter(Boolean).join(", ")}</p>
              </div>
              <p className="order-last basis-full truncate pl-[6.25rem] text-[13px] text-ink-dim md:order-none md:w-64 md:basis-auto md:pl-0 md:text-sm">{tone.chain}</p>
              <div className="flex shrink-0 items-center">
                <IconButton icon="edit" label="Rename" onClick={() => { setEditingId(tone.id); setDraftName(tone.title); }} />
                <IconButton icon="link" label="Share" aria-haspopup="dialog" onClick={() => setSharing(tone)} />
                {confirmingDeleteId === tone.id ? (
                  <Button size="sm" variant="danger" autoFocus onClick={() => remove(tone)} onBlur={() => setConfirmingDeleteId(null)} aria-label={`Confirm: delete ${tone.title} permanently`}>Delete</Button>
                ) : (
                  <IconButton icon="trash" label={`Delete ${tone.title}`} onClick={() => setConfirmingDeleteId(tone.id)} />
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
