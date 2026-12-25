import type { Metadata } from "next";
import Link from "next/link";
import type { CommunityKind } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { optionalActor } from "@/lib/api";
import { COMMUNITY_KINDS, COMMUNITY_SELECT } from "@/lib/communities";
import { compact, LinkButton, PageHeader, Tabs, Toolbar } from "@/components/app/ui";

export const metadata: Metadata = { title: "Communities" };

const KIND_LABEL: Record<CommunityKind, string> = { GENRE: "Genres", INSTRUMENT: "Instruments", GEAR: "Gear", STYLE: "Styles", TOPIC: "Topics" };

export default async function CommunitiesPage({ searchParams }: { searchParams: Promise<{ kind?: string; q?: string }> }) {
  const sp = await searchParams;
  const viewer = await optionalActor();
  const kind = COMMUNITY_KINDS.find((k) => k === sp.kind);
  const q = sp.q?.trim().slice(0, 60);
  const [communities, joined] = await Promise.all([
    prisma.community.findMany({
      where: { archivedAt: null, ...(kind && { kind }), ...(q && { OR: [{ name: { contains: q, mode: "insensitive" } }, { description: { contains: q, mode: "insensitive" } }] }) },
      orderBy: [{ memberCount: "desc" }, { postCount: "desc" }, { name: "asc" }],
      take: 120,
      select: COMMUNITY_SELECT,
    }),
    viewer ? prisma.communityMember.findMany({ where: { userId: viewer.id }, select: { communityId: true } }) : [],
  ]);
  const mine = new Set(joined.map((j) => j.communityId));

  return (
    <div>
      <PageHeader title="Communities" actions={<LinkButton href="/c/new">Start a community</LinkButton>}>
        Groups for genres, instruments, gear and the way you play.
      </PageHeader>
      <Toolbar>
        <Tabs label="Community type" className="min-w-0" items={[{ href: "/c", label: "All", active: !kind }, ...COMMUNITY_KINDS.map((k) => ({ href: `/c?kind=${k}`, label: KIND_LABEL[k], active: kind === k }))]} />
        <form action="/c" role="search" className="w-full pb-2 sm:w-64 sm:pb-0">
          {kind && <input type="hidden" name="kind" value={kind} />}
          <label className="sr-only" htmlFor="cq">Search communities</label>
          <input id="cq" name="q" defaultValue={q} placeholder="Search communities" className="panel-inset h-9 w-full rounded-md px-3 font-body text-sm" />
        </form>
      </Toolbar>
      <ul className="rows border-b border-line">
        {communities.map((c) => (
          <li key={c.id}>
            <Link href={`/c/${c.slug}`} className="grid gap-x-8 gap-y-0.5 py-3.5 font-body hover:bg-surface sm:grid-cols-[240px_minmax(0,1fr)_auto] sm:items-baseline">
              <span className="text-[15px] font-semibold">{c.name}</span>
              <span className="text-sm text-ink-dim sm:truncate">{c.description}</span>
              <span className="text-[13px] tabular-nums text-muted">{mine.has(c.id) && "Joined, "}{compact(c.memberCount)} members, {compact(c.postCount)} posts</span>
            </Link>
          </li>
        ))}
      </ul>
      {!communities.length && <p className="py-4 font-body text-muted">No communities match.</p>}
    </div>
  );
}
