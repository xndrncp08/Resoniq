import type { Metadata } from "next";
import type { CommunityKind } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { optionalActor } from "@/lib/api";
import { COMMUNITY_KINDS, COMMUNITY_SELECT } from "@/lib/communities";
import CommunitySlab from "@/components/social/CommunitySlab";
import { LinkButton, PageHeader, Tabs, Toolbar } from "@/components/app/ui";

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
      <ul className="slabs mt-4 max-sm:[--slab:10rem]">
        {communities.map((c) => <li key={c.id}><CommunitySlab c={c} joined={mine.has(c.id)} /></li>)}
      </ul>
      {!communities.length && <p className="py-4 font-body text-muted">No communities match.</p>}
    </div>
  );
}
