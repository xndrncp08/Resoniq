"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import Icon from "@/components/icons/Icon";
import { compact } from "@/components/app/ui";
import { api } from "@/lib/client-api";

/**
 * One vote, two faces. "amp" (feeds) shows only the upvote as an Amp with the
 * count; "updown" (discussions) adds the downvote and shows the net score.
 */
export default function VoteControl({
  url,
  initialVote,
  initialScore,
  initialUps,
  mode = "amp",
  signedIn,
}: {
  url: string;
  initialVote: -1 | 0 | 1;
  initialScore: number;
  initialUps: number;
  mode?: "amp" | "updown";
  signedIn: boolean;
}) {
  const router = useRouter();
  const [state, setState] = useState({ vote: initialVote, score: initialScore, ups: initialUps });
  const { vote, score, ups } = state;
  // Optimistic, rolled back on failure, and queued per target so fast taps land in order.
  const { mutate } = useMutation({
    scope: { id: url },
    mutationFn: (value: -1 | 0 | 1) => api<{ score: number; vote: -1 | 0 | 1 }>(url, { method: "PUT", body: { value } }),
    onMutate: (next) => {
      const previous = state;
      setState((s) => ({ vote: next, score: s.score + next - s.vote, ups: s.ups + (next === 1 ? 1 : 0) - (s.vote === 1 ? 1 : 0) }));
      return previous;
    },
    onSuccess: (res) => setState((s) => ({ ...s, score: res.score, vote: res.vote })),
    onError: (_err, _next, previous) => previous && setState(previous),
  });

  function cast(next: -1 | 0 | 1) {
    if (!signedIn) return router.push(`/login?callbackUrl=${encodeURIComponent(location.pathname)}`);
    mutate(next);
  }

  const up = vote === 1;
  if (mode === "amp") {
    return (
      <button type="button" onClick={() => cast(up ? 0 : 1)} aria-pressed={up} aria-label={up ? `Amped, ${ups} amps. Remove amp` : `Amp this, ${ups} amps`} className={`tap-clean inline-flex h-9 items-center gap-1.5 rounded-md px-2.5 text-sm tabular-nums transition-colors hover:bg-surface-2 hover:text-ink ${up ? "font-semibold text-ink" : "text-muted"}`}>
        <Icon name={up ? "amp-up-filled" : "amp-up"} size={20} />
        {compact(ups)}
      </button>
    );
  }
  return (
    <div className="inline-flex items-center">
      <button type="button" onClick={() => cast(up ? 0 : 1)} aria-pressed={up} aria-label="Upvote" className={`tap-clean flex h-9 w-9 items-center justify-center rounded-md hover:bg-surface-2 ${up ? "text-ink" : "text-muted hover:text-ink"}`}>
        <Icon name={up ? "amp-up-filled" : "amp-up"} size={19} />
      </button>
      <span className={`min-w-[2ch] text-center tabular-nums text-sm ${vote ? "font-semibold text-ink" : "text-ink-dim"}`} aria-live="polite">{compact(score)}</span>
      <button type="button" onClick={() => cast(vote === -1 ? 0 : -1)} aria-pressed={vote === -1} aria-label="Downvote" className={`tap-clean flex h-9 w-9 items-center justify-center rounded-md hover:bg-surface-2 ${vote === -1 ? "text-ink" : "text-muted hover:text-ink"}`}>
        <Icon name="amp-down" size={19} />
      </button>
    </div>
  );
}
