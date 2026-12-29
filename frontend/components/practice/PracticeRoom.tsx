"use client";

import { useEffect, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import { useQuery } from "@tanstack/react-query";
import { Button, LinkButton, Spinner } from "@/components/app/ui";
import LoopPlayer from "@/components/practice/LoopPlayer";
import Metronome from "@/components/practice/Metronome";
import TempoLadder, { NewPassage, OnTheStand } from "@/components/practice/TempoLadder";
import { useClick } from "@/components/practice/useClick";
import { errorMessage } from "@/lib/client-api";
import { nextRung, partOf } from "@/lib/practice";
import type { PassageView } from "@/lib/practice-ladder";
import { passagesQuery } from "@/lib/queries/practice";

type Riff = { title: string; bpm: number | null; takes: { id: string; label: string | null; src: string }[] };

/**
 * The metronome, the looper and the ladder, sharing one tempo. `passageId`
 * opens with that passage on the metronome; `work` (a riff or a song from a
 * setlist) opens with its passage, or offers to start one.
 */
export default function PracticeRoom({ passageId, work, riff }: { passageId?: string; work?: { title: string; bpm: number | null }; riff?: Riff | null }) {
  const { data: session, status } = useSession();
  const userId = session?.user?.id ?? null;
  const { data: list, isPending, isError, error, refetch } = useQuery({ ...passagesQuery(userId ?? ""), enabled: !!userId });
  const [chosen, setChosen] = useState<string | null | undefined>(undefined);
  // Until something is chosen here, it's what the link asked for.
  const linked = chosen === undefined ? list?.find((p) => p.id === passageId || (work && partOf(p.title, work.title))) : undefined;
  const active = linked ?? list?.find((p) => p.id === chosen) ?? null;
  const click = useClick(active?.targetBpm);
  const { setMetronome } = click;

  const opened = useRef(false);
  useEffect(() => {
    if (!linked || opened.current) return;
    opened.current = true;
    setMetronome({ bpm: nextRung(linked.takes, linked.targetBpm) });
  }, [linked, setMetronome]);

  function practise(p: PassageView) {
    setChosen(p.id);
    setMetronome({ bpm: nextRung(p.takes, p.targetBpm) });
    click.start();
    document.getElementById("pulse-h")?.parentElement?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" });
  }

  return (
    <div className="grid items-start gap-x-10 gap-y-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
      <Metronome click={click}>{active && userId ? <OnTheStand key={active.id} passage={active} userId={userId} bpm={click.bpm} setBpm={(bpm) => setMetronome({ bpm })} onDone={() => { setChosen(null); click.stop(); }} /> : undefined}</Metronome>
      <div className="flex min-w-0 flex-col gap-10">
        <section aria-labelledby="ladder-h" className={riff ? "order-1" : undefined}>
          <h2 id="ladder-h" className="head">Working up to speed</h2>
          <p className="mb-5 mt-1 max-w-2xl font-body text-sm text-muted">Give a passage a target tempo. Each clean take moves the click up a few BPM, and what you haven&apos;t played for a while comes first. Private to you.</p>
          {status === "loading" || (userId && isPending) ? (
            <div className="flex items-center gap-2 text-sm text-muted"><Spinner /> Loading your passages…</div>
          ) : !userId ? (
            <div className="flex flex-wrap items-center gap-4 border-y border-line py-4 font-body">
              <p className="mr-auto text-sm text-ink-dim">Keeping your passages needs an account. The metronome and loop player don&apos;t.</p>
              <LinkButton href="/login?callbackUrl=/practice">Sign in</LinkButton>
            </div>
          ) : isError ? (
            <div role="alert" className="flex items-center gap-3 text-sm text-danger">{errorMessage(error)} <Button size="sm" onClick={() => void refetch()}>Retry</Button></div>
          ) : (
            <>
              {!!list?.length && <TempoLadder passages={list} userId={userId} activeId={active?.id ?? null} onPractise={practise} />}
              <NewPassage userId={userId} first={!list?.length} title={linked ? undefined : work?.title} bpm={work?.bpm ?? undefined} onAdded={practise} />
            </>
          )}
        </section>
        <LoopPlayer riff={riff} />
      </div>
    </div>
  );
}
