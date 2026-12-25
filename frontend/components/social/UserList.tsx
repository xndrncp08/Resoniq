"use client";

import Link from "next/link";
import InfiniteList from "@/components/social/InfiniteList";
import { Avatar } from "@/components/app/ui";

type U = { id: string; handle: string; name: string | null; image: string | null };

export default function UserList({ endpoint, initial, cursor }: { endpoint: string; initial: U[]; cursor: string | null }) {
  return (
    <InfiniteList
      endpoint={endpoint}
      initial={initial}
      initialCursor={cursor}
      className="divide-y divide-line border-y border-line"
      empty={<p className="font-body text-muted">Nobody here yet.</p>}
      render={(u) => (
        <Link href={`/u/${u.handle}`} className="flex items-center gap-3 py-3 hover:bg-surface">
          <Avatar user={u} size={40} />
          <span className="min-w-0"><span className="block truncate font-body font-medium">{u.name ?? u.handle}</span><span className="text-[13px] text-muted">@{u.handle}</span></span>
        </Link>
      )}
    />
  );
}
