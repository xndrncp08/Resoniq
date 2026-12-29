import type { Metadata } from "next";
import Link from "next/link";
import { optionalActor } from "@/lib/api";
import { risingMusicians, suggestedCommunities, trendingTags } from "@/lib/discovery";
import { popularGear } from "@/lib/gear";
import { listPosts } from "@/lib/posts";
import { MUSIC_WHERE } from "@/lib/music";
import { listTones } from "@/lib/tones";
import { tonesForYou } from "@/lib/for-you";
import QuickSearch from "@/components/app/QuickSearch";
import { communitySize, EmptyState, LinkButton, Mark, PageHeader, SectionHead } from "@/components/app/ui";
import PostCard from "@/components/social/PostCard";
import MusicianRow from "@/components/social/MusicianRow";
import { paintFor } from "@/components/rig/worlds";
import { KIND_ICON, KIND_PAINT } from "@/components/tone/gear-icons";
import ToneTile, { ToneTiles } from "@/components/tone/ToneTile";
import FeaturedStrip from "@/components/social/FeaturedStrip";

export const metadata: Metadata = { title: "Discover" };

export default async function ExplorePage() {
  const viewer = await optionalActor();
  const vid = viewer?.id ?? null;
  const [hot, videos, music, tones, communities, gear, musicians, tags, picks] = await Promise.all([
    listPosts({}, vid, { sort: "top", window: "week", cursor: null, limit: 4 }),
    listPosts({ media: { some: { kind: "VIDEO", status: "READY" } } }, vid, { sort: "hot", cursor: null, limit: 4 }),
    listPosts(MUSIC_WHERE, vid, { sort: "new", cursor: null, limit: 4 }),
    listTones(vid, { sort: "popular", cursor: null, limit: 8 }),
    suggestedCommunities(vid, 8),
    popularGear(null, 8),
    risingMusicians(vid, 6),
    trendingTags(7, 16),
    vid ? tonesForYou(vid, 4) : [],
  ]);
  // Picks with no reason are just the most saved tones, which have their own section.
  const forYou = picks.filter((p) => p.why);
  const empty = !hot.items.length && !tones.items.length;
  // Each post appears once, under the most specific heading it fits.
  const shown = new Set<string>();
  const once = <T extends { id: string }>(items: T[]) => items.filter((p) => !shown.has(p.id) && shown.add(p.id));
  const columns = [
    { title: "New music", href: "/music", posts: once(music.items) },
    { title: "Performances", href: "/feed?sort=hot&category=PERFORMANCE", posts: once(videos.items) },
    { title: "Top this week", href: "/feed?sort=top&t=week", posts: once(hot.items) },
  ].filter((c) => c.posts.length);

  return (
    <div className="space-y-12">
      <div>
        <PageHeader title="Discover" search={
          <QuickSearch placeholder="Musicians, tones, pedals, communities" className="panel-inset h-12 rounded-md pl-10 pr-4 text-base" />
        } />
        {tags.length > 0 && (
          <nav aria-label="Trending tags" className="shout font-body">{tags.map((t) => <Link key={t.tag} href={`/tag/${t.tag}`}>#{t.tag}</Link>)}</nav>
        )}
      </div>

      <FeaturedStrip placement="EXPLORE" viewerId={vid} />

      {empty && <EmptyState icon="explore" title="Nothing to discover yet" action={<LinkButton href="/new" variant="primary">Write a post</LinkButton>}>Posts, popular tones and rising musicians appear here from real activity only.</EmptyState>}

      {forYou.length > 0 && (
        <section><SectionHead title="Near what you play" href="/tones" /><div className="tiles mt-3">{forYou.map((p) => <ToneTile key={p.tone.id} tone={p.tone} why={p.why} />)}</div></section>
      )}

      {tones.items.length > 0 && (
        <section><SectionHead title={tones.items.some((t) => t.saveCount > 0) ? "Most saved tones" : "Tones to try"} href="/tones?sort=popular" /><div className="mt-3"><ToneTiles tones={tones.items} /></div></section>
      )}

      <div className="grid gap-x-16 gap-y-12 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-12">
          {columns.map((c) => (
            <section key={c.title}>
              <SectionHead title={c.title} href={c.href} />
              <div className="divide-y divide-line border-t border-line">{c.posts.map((p) => <PostCard key={p.id} post={p} signedIn={!!viewer} />)}</div>
            </section>
          ))}
        </div>
        <aside className="space-y-12">
          {musicians.length > 0 && (
            <section>
              <SectionHead title="Rising musicians" href="/musicians" />
              <div className="-mx-3">{musicians.map((m) => <MusicianRow key={m.id} u={m} />)}</div>
            </section>
          )}
          {communities.length > 0 && <section>
            <SectionHead title="Communities" href="/c" />
            <ul className="rows border-t border-line">
              {communities.map((c) => (
                <li key={c.id}>
                  <Link href={`/c/${c.slug}`} className="flex items-center gap-3 py-2.5 font-body hover:bg-surface">
                    <Mark paint={paintFor(c.slug)} letter={c.name} />
                    <span className="min-w-0 flex-1"><span className="name block truncate">{c.name}</span><span className="line-clamp-1 text-[13px] text-muted">{c.description}</span></span>
                    <span className="shrink-0 text-[13px] tabular-nums text-muted">{communitySize(c)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>}
          {gear.length > 0 && (
            <section>
              <SectionHead title="Gear in shared tones" href="/gear" />
              <ul className="rows border-t border-line">
                {gear.map((g) => (
                  <li key={g.id}><Link href={`/gear/${g.slug}`} className="flex items-center gap-3 py-2 font-body text-[15px] hover:bg-surface"><Mark paint={KIND_PAINT[g.kind]} icon={KIND_ICON[g.kind]} /><span className="min-w-0 flex-1 truncate">{g.brand} <span className="font-semibold">{g.model}</span></span><span className="shrink-0 text-[13px] tabular-nums text-muted">{g.uses} tones</span></Link></li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
