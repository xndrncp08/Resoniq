"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Avatar, TimeAgo } from "@/components/app/ui";
import Icon from "@/components/icons/Icon";
import { conversationsQuery } from "@/lib/queries/conversations";
import type { ConversationSummary } from "@/lib/messaging-shared";

/** The inbox: direct conversations and projects, newest activity first, refreshed while visible. */
export default function ConversationList({ userId, kind, initial }: { userId: string; kind: "DIRECT" | "PROJECT" | null; initial: ConversationSummary[] }) {
  const { data = initial } = useQuery({
    ...conversationsQuery(userId, kind),
    initialData: initial,
    initialDataUpdatedAt: () => Date.now(),
    refetchInterval: 15_000,
  });
  if (!data.length) return null;
  return (
    <ul className="rows border-y border-line">
      {data.map((c) => {
        const others = c.members.filter((m) => m.id !== userId);
        return (
          <li key={c.id}>
            <Link href={`/messages/${c.id}`} className="flex items-center gap-3 py-3 hover:bg-surface">
              {c.kind === "PROJECT" ? (
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-surface-3 text-muted"><Icon name="users" size={22} /></span>
              ) : (
                <Avatar user={others[0] ?? { handle: "?", name: null, image: null }} size={44} />
              )}
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline gap-2">
                  <span className={`truncate font-body text-[15px] ${c.unread ? "font-semibold text-ink" : "text-ink"}`}>{c.title}</span>
                  {c.kind === "PROJECT" && <span className="shrink-0 font-body text-[13px] text-muted">Project, {c.members.length} member{c.members.length === 1 ? "" : "s"}</span>}
                </span>
                <span className="mt-0.5 flex items-center gap-2 font-body text-sm text-muted">
                  {c.pendingInvite && <span className="shrink-0 font-semibold text-ink">Invite</span>}
                  <span className="truncate">{c.last ? `${c.last.author}: ${c.last.body}` : "No messages yet"}</span>
                </span>
              </span>
              <span className="flex shrink-0 flex-col items-end gap-1.5">
                {c.last && <TimeAgo iso={c.last.at} className="font-body text-[13px] text-muted" />}
                {c.unread && <span className="h-2 w-2 rounded-full bg-copper" aria-label="Unread" />}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
