import type { Metadata } from "next";
import Link from "next/link";
import { optionalActor } from "@/lib/api";
import { searchAll, searchCommunities, searchGearItems, searchMusicians, searchPosts, searchTones, SEARCH_TYPES, type SearchType } from "@/lib/search";
import Icon from "@/components/icons/Icon";
import { compact, EmptyState, SectionHead, Tabs, Toolbar } from "@/components/app/ui";
import LinkSelect from "@/components/app/LinkSelect";
import PostCard from "@/components/social/PostCard";
import MusicianRow from "@/components/social/MusicianRow";
import { ToneRows } from "@/components/tone/ToneRow";
import { KIND_ICON } from "@/components/tone/gear-icons";
import { parseToneSource } from "@/lib/tones";

export const metadata: Metadata = { title: "Search", robots: { index: false } };

const LABEL: Record<SearchType, string> = { posts: "Posts", tones: "Tones", musicians: "Musicians", communities: "Communities", gear: "Gear" };

type Results = Awaited<ReturnType<typeof searchAll>>;

function Section({ title, href, children, show }: { title: string; href: string; children: React.ReactNode; show: boolean }) {
  return show ? <section><SectionHead title={title} href={href} />{children}</section> : null;
}

const CommunityRow = ({ c }: { c: Results["communities"][number] }) => (
  <Link href={`/c/${c.slug}`} className="flex items-baseline justify-between gap-3 py-3 font-body hover:bg-surface"><span className="text-[15px] font-semibold">{c.name}</span><span className="text-[13px] tabular-nums text-muted">{compact(c.memberCount)} members</span></Link>
);
const GearRow = ({ g }: { g: Results["gear"][number] }) => (
  <Link href={`/gear/${g.slug}`} className="flex items-center gap-3 py-3 font-body text-[15px] hover:bg-surface"><Icon name={KIND_ICON[g.kind]} size={20} className="shrink-0 text-muted" />{g.brand} {g.model}</Link>
);

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string; type?: string; source?: string }> }) {
  const sp = await searchParams;
  const q = sp.q?.trim().slice(0, 100) ?? "";
  const type = SEARCH_TYPES.find((t) => t === sp.type);
  const viewer = await optionalActor();
  const vid = viewer?.id ?? null;
  const enc = encodeURIComponent(q);
  const source = parseToneSource(sp.source);

  let all: Results | null = null;
  let one: { type: SearchType; items: unknown[] } | null = null;
  if (q.length >= 2) {
    if (type) {
      const items = await { posts: () => searchPosts(q, vid), tones: () => searchTones(q, vid, 0, undefined, source), musicians: () => searchMusicians(q), communities: () => searchCommunities(q), gear: () => searchGearItems(q) }[type]();
      one = { type, items };
    } else all = await searchAll(q, vid);
  }
  const nothing = all ? Object.values(all).every((v) => v.length === 0) : one ? one.items.length === 0 : false;

  const href = (t: SearchType) => `/search?q=${enc}&type=${t}`;
  const posts = (items: Results["posts"]) => <div className="divide-y divide-line border-t border-line">{items.map((p) => <PostCard key={p.id} post={p} signedIn={!!viewer} />)}</div>;
  const musicians = (items: Results["musicians"]) => <div className="-mx-3 grid sm:grid-cols-2">{items.map((u) => <MusicianRow key={u.id} u={u} />)}</div>;
  const gear = (items: Results["gear"]) => <div className="rows border-y border-line">{items.map((g) => <GearRow key={g.id} g={g} />)}</div>;
  const communities = (items: Results["communities"]) => <div className="rows border-y border-line">{items.map((c) => <CommunityRow key={c.id} c={c} />)}</div>;

  return (
    <div className="space-y-6">
      <h1 className="font-display text-display-md font-semibold">Search</h1>
      <form action="/search" role="search" className="relative max-w-2xl">
        <Icon name="search" size={20} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
        <label htmlFor="sq" className="sr-only">Search Resoniq</label>
        <input id="sq" name="q" defaultValue={q} autoFocus={!q} placeholder="Musicians, tones, gear, posts" className="panel-inset h-12 w-full rounded-md pl-12 pr-4 font-body text-base" />
        {type && <input type="hidden" name="type" value={type} />}
      </form>
      {q && (
        <Toolbar>
          <Tabs label="Result type" items={[{ href: `/search?q=${enc}`, label: "All", active: !type }, ...SEARCH_TYPES.map((t) => ({ href: href(t), label: LABEL[t], active: type === t }))]} />
          {type === "tones" && <LinkSelect label="From" items={[{ href: href("tones"), label: "Everyone", active: !source }, { href: `${href("tones")}&source=members`, label: "Members", active: source === "members" }, { href: `${href("tones")}&source=generated`, label: "Resoniq", active: source === "generated" }]} />}
        </Toolbar>
      )}
      {!q && <p className="max-w-xl font-body text-[15px] text-muted">Try a player, a pedal (<Link className="link" href="/search?q=tube%20screamer">tube screamer</Link>), a style (<Link className="link" href="/search?q=%22edge%20of%20breakup%22">&quot;edge of breakup&quot;</Link>) or a community. To find people by instrument and genre, use <Link href="/musicians" className="link">Musicians</Link>.</p>}
      {nothing && <EmptyState icon="search" title={`Nothing matched “${q}”`}>Try fewer words, or another type of result.</EmptyState>}

      {all && (
        <div className="space-y-12">
          <Section title="Musicians" href={href("musicians")} show={all.musicians.length > 0}>{musicians(all.musicians)}</Section>
          <Section title="Tones" href={href("tones")} show={all.tones.length > 0}><ToneRows tones={all.tones} /></Section>
          <Section title="Gear" href={href("gear")} show={all.gear.length > 0}>{gear(all.gear)}</Section>
          <Section title="Communities" href={href("communities")} show={all.communities.length > 0}>{communities(all.communities)}</Section>
          <Section title="Posts" href={href("posts")} show={all.posts.length > 0}><div className="max-w-[720px]">{posts(all.posts)}</div></Section>
        </div>
      )}
      {one && one.items.length > 0 && (
        <>
          {one.type === "posts" && <div className="max-w-[720px]">{posts(one.items as Results["posts"])}</div>}
          {one.type === "tones" && <ToneRows tones={one.items as Results["tones"]} />}
          {one.type === "musicians" && <>{musicians(one.items as Results["musicians"])}<Link href="/musicians" className="link font-body text-sm">Filter musicians by instrument and genre</Link></>}
          {one.type === "communities" && communities(one.items as Results["communities"])}
          {one.type === "gear" && gear(one.items as Results["gear"])}
        </>
      )}
    </div>
  );
}
