import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { optionalActor } from "@/lib/api";
import { COMMUNITY_SELECT, isCommunityModerator, type CommunityRule } from "@/lib/communities";
import { can } from "@/lib/permissions";
import { listPosts, type FeedSort, type TopWindow } from "@/lib/posts";
import { AUTHOR_SELECT } from "@/lib/profiles";
import Icon from "@/components/icons/Icon";
import { Avatar, compact, EmptyState, LinkButton, PageHeader, SectionHead, Tabs, Toolbar } from "@/components/app/ui";
import { paintFor } from "@/components/rig/worlds";
import PostFeed from "@/components/social/PostFeed";
import ToggleButton from "@/components/social/ToggleButton";
import Link from "next/link";
import { OPEN_TO_LABEL, isOpenTo } from "@/lib/portfolio-options";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ sort?: string; t?: string; view?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const c = await prisma.community.findUnique({ where: { slug: (await params).slug }, select: { name: true, description: true } });
  return c ? { title: c.name, description: c.description } : { title: "Community not found" };
}

export default async function CommunityPage({ params, searchParams }: Props) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const viewer = await optionalActor();
  const c = await prisma.community.findUnique({
    where: { slug: slug.toLowerCase() },
    select: { ...COMMUNITY_SELECT, members: { where: { role: "MODERATOR", user: { status: { not: "BANNED" } } }, select: { user: { select: AUTHOR_SELECT } }, take: 12 } },
  });
  if (!c) notFound();
  const unanswered = sp.view === "unanswered";
  const sort: FeedSort = unanswered ? "new" : sp.sort === "new" || sp.sort === "top" ? sp.sort : "hot";
  const window: TopWindow = (["day", "week", "month", "year", "all"] as const).find((w) => w === sp.t) ?? "week";
  const [page, joined, canMod, open] = await Promise.all([
    listPosts({ communityId: c.id }, viewer?.id ?? null, { sort, window, unanswered, cursor: null, limit: 15 }),
    viewer ? prisma.communityMember.findUnique({ where: { userId_communityId: { userId: viewer.id, communityId: c.id } } }) : null,
    viewer ? Promise.resolve(can(viewer.role, "content.moderate")).then(async (staff) => staff || (await isCommunityModerator(viewer.id, c.id))) : false,
    // Members who've said they're open to playing with others: this community's own directory.
    prisma.communityMember.findMany({
      where: { communityId: c.id, user: { status: "ACTIVE", kind: "PERSON", openTo: { isEmpty: false }, ...(viewer && { id: { not: viewer.id } }) } },
      orderBy: { joinedAt: "desc" },
      take: 6,
      select: { user: { select: { ...AUTHOR_SELECT, openTo: true, instruments: true } } },
    }),
  ]);
  const rules = (Array.isArray(c.rules) ? c.rules : []) as CommunityRule[];
  const about = (
    <div className="space-y-8 font-body">
      {rules.length > 0 && (
        <section>
          <SectionHead title="Rules" />
          <ol className="list-decimal space-y-2.5 pl-4 text-sm marker:text-muted">
            {rules.map((r, i) => <li key={i}><span className="font-semibold">{r.title}</span>{r.body && <p className="mt-0.5 text-muted">{r.body}</p>}</li>)}
          </ol>
        </section>
      )}
      {open.length > 0 && (
        <section>
          <SectionHead title="Open to playing" />
          <ul>
            {open.map(({ user }) => (
              <li key={user.id}>
                <Link href={`/u/${user.handle}`} className="-mx-2 flex items-center gap-3 rounded-md px-2 py-1.5 hover:bg-surface">
                  <Avatar user={user} size={34} />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold">{user.name ?? user.handle}</span>
                    <span className="block truncate text-[13px] text-muted">{user.openTo.filter(isOpenTo).slice(0, 2).map((o) => OPEN_TO_LABEL[o]).join(", ")}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="text-sm">
        <SectionHead title="Moderators" />
        {c.members.length ? (
          <ul>{c.members.map(({ user }) => <li key={user.id}><Link href={`/u/${user.handle}`} className="-mx-2 flex items-center gap-3 rounded-md px-2 py-1.5 hover:bg-surface"><Avatar user={user} size={28} /> {user.name ?? user.handle}</Link></li>)}</ul>
        ) : <p className="text-muted">Resoniq staff.</p>}
        {canMod && <p className="mt-2 text-[13px] text-muted">You can moderate here: open a post to remove or restore it.</p>}
      </section>
    </div>
  );

  return (
    <>
      <PageHeader
        title={c.name}
        paint={paintFor(c.slug)}
        actions={!c.archivedAt && (
          <>
            <ToggleButton url={`/api/communities/${c.slug}/membership`} initial={!!joined} on="Joined" off="Join" signedIn={!!viewer} />
            <LinkButton href={`/new?community=${c.slug}`} icon="plus">Post</LinkButton>
          </>
        )}
      >
        <p>{c.description}</p>
        <p className="mt-1 text-[13px] tabular-nums">c/{c.slug}, {compact(c.memberCount)} member{c.memberCount === 1 ? "" : "s"}, {compact(c.postCount)} post{c.postCount === 1 ? "" : "s"}</p>
        {c.archivedAt && <p className="mt-2 text-amber">This community is archived and read-only.</p>}
      </PageHeader>
      <div className="flex gap-16">
        <div className="min-w-0 max-w-[720px] flex-1">
          <Toolbar>
            <Tabs label="Sort" items={[
              ...(["hot", "new", "top"] as const).map((s) => ({ href: `/c/${c.slug}?sort=${s}`, label: s[0].toUpperCase() + s.slice(1), active: !unanswered && sort === s })),
              { href: `/c/${c.slug}?view=unanswered`, label: "Unanswered", active: unanswered },
            ]} />
          </Toolbar>
          {/* Phones get the rules and moderators too, before the first post. */}
          <details className="group border-b border-line lg:hidden">
            <summary className="flex cursor-pointer list-none items-center justify-between py-3 font-body text-sm font-medium">About this community <Icon name="chevron-down" size={16} className="text-muted transition-transform group-open:rotate-180" /></summary>
            <div className="pb-6 pt-2">{about}</div>
          </details>
          <PostFeed key={`${sort}-${window}-${unanswered}`} endpoint={`/api/communities/${c.slug}/posts?sort=${sort}&t=${window}&limit=15${unanswered ? "&unanswered=1" : ""}`} initial={page.items} cursor={page.nextCursor} signedIn={!!viewer} voteMode="updown" empty={unanswered ? <EmptyState icon="check" title="Every question has an answer">Ask one of your own, or browse what people are talking about.</EmptyState> : <EmptyState icon="community" title="No posts yet" action={<LinkButton href={`/new?community=${c.slug}`} variant="primary">Start the first thread</LinkButton>} />} />
        </div>
        <aside aria-label="About this community" className="hidden w-[280px] shrink-0 pt-2 lg:block">{about}</aside>
      </div>
    </>
  );
}
