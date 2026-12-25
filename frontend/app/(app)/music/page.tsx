import type { Metadata } from "next";
import Link from "next/link";
import { optionalActor } from "@/lib/api";
import { listPosts } from "@/lib/posts";
import { artistsToDiscover, forYouWhere, genreWhere, musicGenres, MUSIC_WHERE } from "@/lib/music";
import LinkSelect from "@/components/app/LinkSelect";
import { EmptyState, LinkButton, PageHeader, SectionHead, Tabs, Toolbar } from "@/components/app/ui";
import PostFeed from "@/components/social/PostFeed";
import MusicianRow from "@/components/social/MusicianRow";

export const metadata: Metadata = { title: "Music", description: "Original music from Resoniq musicians: songs and recordings, with who played on them. Browse by genre." };

type Props = { searchParams: Promise<{ genre?: string; scope?: string; sort?: string }> };

export default async function MusicPage({ searchParams }: Props) {
  const sp = await searchParams;
  const viewer = await optionalActor();
  const genre = typeof sp.genre === "string" && sp.genre.length <= 24 ? sp.genre.toLowerCase() : null;
  const forYou = sp.scope === "for-you" && !!viewer;
  const sort = sp.sort === "top" ? "top" : "new";
  const where = { AND: [MUSIC_WHERE, ...(genre ? [genreWhere(genre)] : []), ...(forYou && viewer ? [await forYouWhere(viewer.id)] : [])] };
  const [page, genres, artists] = await Promise.all([
    listPosts(where, viewer?.id ?? null, { sort, window: "all", cursor: null, limit: 12 }),
    musicGenres(),
    artistsToDiscover(viewer?.id ?? null),
  ]);
  const qs = (patch: Record<string, string | null>) => {
    const p = new URLSearchParams({ ...(genre && { genre }), ...(forYou && { scope: "for-you" }), ...(sort !== "new" && { sort }) });
    for (const [k, v] of Object.entries(patch)) {
      if (v) p.set(k, v);
      else p.delete(k);
    }
    const s = p.toString();
    return `/music${s ? `?${s}` : ""}`;
  };
  return (
    <>
      <PageHeader title="Music">Songs and recordings released on Resoniq. Every credit was confirmed by the musician.</PageHeader>
      <div className="flex gap-x-16 gap-y-10 max-lg:flex-col">
        <div className="min-w-0 max-w-[720px] flex-1">
          <Toolbar>
            <Tabs label="Browse music" items={[
              { href: qs({ scope: null }), label: "All", active: !forYou },
              ...(viewer ? [{ href: qs({ scope: "for-you" }), label: "For you", active: forYou }] : []),
            ]} />
            <LinkSelect label="Sort" items={[{ href: qs({ sort: null }), label: "Newest", active: sort === "new" }, { href: qs({ sort: "top" }), label: "Top", active: sort === "top" }]} />
          </Toolbar>
          {genres.length > 0 && (
            <nav aria-label="Genres" className="scrollbar-none -mx-4 flex gap-1.5 overflow-x-auto px-4 pt-4 font-body sm:mx-0 sm:flex-wrap sm:px-0">
              <Link href={qs({ genre: null })} aria-current={!genre ? "page" : undefined} className="option shrink-0">Any genre</Link>
              {genres.map((g) => <Link key={g} href={qs({ genre: g })} aria-current={genre === g ? "page" : undefined} className="option shrink-0">{g}</Link>)}
            </nav>
          )}
        <PostFeed
          endpoint={`/api/music?limit=12&sort=${sort}${genre ? `&genre=${encodeURIComponent(genre)}` : ""}${forYou ? "&scope=for-you" : ""}`}
          initial={page.items}
          cursor={page.nextCursor}
          signedIn={!!viewer}
          empty={<EmptyState icon="waveform" title={forYou ? "Nothing for you yet" : genre ? `No ${genre} releases yet` : "No releases yet"} action={<LinkButton href="/riffs" variant="primary">Start with a riff</LinkButton>}>{forYou ? "Follow musicians, or add genres to your profile, and their releases will show up here." : "Record an idea, write the song, and publish it from the Riff Vault or the Songwriting Canvas."}</EmptyState>}
        />
        </div>
        <aside aria-label="Artists to discover" className="shrink-0 pt-2 lg:w-[280px]">
          <SectionHead title="Artists to discover" />
          {artists.length ? <div className="-mx-3">{artists.map((a) => <MusicianRow key={a.id} u={a} />)}</div> : <p className="font-body text-sm text-muted">Artists appear here once they release music.</p>}
        </aside>
      </div>
    </>
  );
}
