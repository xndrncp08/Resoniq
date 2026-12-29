import type { Metadata } from "next";
import Link from "next/link";
import { Avatar, Button, EmptyState, LinkButton, PageHeader } from "@/components/app/ui";
import { discoverMusicians, playMates } from "@/lib/discovery";
import { optionalActor } from "@/lib/api";
import { OPEN_TO, OPEN_TO_LABEL, isOpenTo } from "@/lib/portfolio-options";
import { INSTRUMENTS, INSTRUMENT_LABEL, type Instrument } from "@/lib/instruments";
import { musicianDirectoryHref, parseMusicianFilters, type DirectoryParams } from "@/lib/musician-directory";

type Props = { searchParams: Promise<DirectoryParams> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const filtered = Object.values(await searchParams).some(Boolean);
  return {
    title: "Musicians",
    description: "Find musicians by instrument and genre. Hear their music and start a conversation.",
    ...(filtered && { robots: { index: false, follow: true } }),
  };
}

const field = "panel-inset mt-1.5 h-10 w-full min-w-0 rounded-md px-3 font-body text-[15px]";
type Player = { handle: string; name: string | null; image: string | null; location?: string | null };

/** One musician: who they are, what they play, and what they're open to. */
function PlayerCard({ u, plays, detail }: { u: Player; plays: string; detail: string }) {
  return (
    <li>
      <Link href={`/u/${u.handle}`} className="slab h-full bg-surface font-body hover:bg-surface-2">
        <span className="flex items-center gap-3.5">
          <Avatar user={u} size={64} />
          <span className="min-w-0"><span className="head !p-0 block truncate">{u.name ?? u.handle}</span><span className="mt-0.5 block truncate text-[13px] text-muted">@{u.handle}{u.location && `, ${u.location}`}</span></span>
        </span>
        <span className="mt-3.5 text-[15px] font-semibold leading-snug first-letter:uppercase">{plays}</span>
        <span className="mt-1 line-clamp-2 text-sm text-ink-dim">{detail}</span>
      </Link>
    </li>
  );
}

const instruments = (list: string[]) => list.map((i) => INSTRUMENT_LABEL[i as Instrument] ?? i).join(", ");
const openTo = (list: string[]) => { const known = list.filter(isOpenTo).slice(0, 2).map((o) => OPEN_TO_LABEL[o].toLowerCase()); return known.length ? `Open to ${known.join(", ")}` : ""; };

export default async function MusiciansPage({ searchParams }: Props) {
  const filters = parseMusicianFilters(await searchParams);
  const viewer = await optionalActor();
  const [{ items: everyone, nextCursor }, mates] = await Promise.all([discoverMusicians(filters), viewer ? playMates(viewer.id) : null]);
  const filtered = !!(filters.q || filters.instrument || filters.genre || filters.open || filters.available);
  const suggested = filtered || filters.after ? [] : (mates?.items ?? []);
  // Nobody needs to find themselves, or the same player twice on one page.
  const items = everyone.filter((u) => u.id !== viewer?.id && !suggested.some((m) => m.id === u.id));
  const now = new Date();

  return (
    <>
      <PageHeader title="Musicians" actions={<><LinkButton href="/tag/collaboration?sort=new">Collaboration posts</LinkButton><LinkButton href="/new?prompt=collaboration" variant="primary" icon="plus">Post an invite</LinkButton></>}>
        Find players by instrument, genre and what they&apos;re open to.
      </PageHeader>

      <form key={musicianDirectoryHref({ ...filters, after: "" })} action="/musicians" role="search" aria-label="Find musicians" className="border-b border-line pb-6">
        <div className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr_auto]">
          <label className="min-w-0"><span className="label-engraved">Name, handle or bio</span><input type="search" name="q" defaultValue={filters.q} maxLength={100} className={field} /></label>
          <label className="min-w-0"><span className="label-engraved">Instrument</span><select name="instrument" defaultValue={filters.instrument ?? ""} className={field}><option value="">Any instrument</option>{INSTRUMENTS.map((i) => <option key={i} value={i}>{INSTRUMENT_LABEL[i]}</option>)}</select></label>
          <label className="min-w-0"><span className="label-engraved">Genre</span><input name="genre" defaultValue={filters.genre} maxLength={24} placeholder="jazz, OPM, soul" className={field} /></label>
          <label className="min-w-0"><span className="label-engraved">Open to</span><select name="open" defaultValue={filters.open ?? ""} className={field}><option value="">Anything</option>{OPEN_TO.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</select></label>
          <Button type="submit" icon="search">Find musicians</Button>
        </div>
        <label className="mt-3 inline-flex cursor-pointer items-center gap-2 font-body text-sm text-ink-dim"><input type="checkbox" name="available" value="1" defaultChecked={!!filters.available} className="h-4 w-4" /> Available for sessions now</label>
      </form>

      <div className="mt-8 space-y-12">
        {mates && !filtered && !filters.after && (
          <section aria-labelledby="mates-heading">
            <h2 id="mates-heading" className="head">Players for you</h2>
            {mates.items.length ? (
              <ul className="slabs mt-3 [--slab:20rem]">
                {mates.items.map((u) => (
                  <PlayerCard key={u.id} u={u} plays={instruments(u.why.plays)} detail={[u.why.genres.length > 0 && `You both play ${u.why.genres.slice(0, 3).join(", ")}`, u.why.near && "near you", openTo(u.openTo)].filter(Boolean).join(". ")} />
                ))}
              </ul>
            ) : (
              <p className="mt-1.5 max-w-xl font-body text-[15px] text-muted">
                {mates.missing ? <>Add your {mates.missing} in <Link href="/settings" className="link">settings</Link> to see people who play the parts you don&apos;t.</> : "Nobody matches yet. This fills with people who share a genre with you and play a part you don't."}
              </p>
            )}
          </section>
        )}

        {(items.length > 0 || !suggested.length) && <section aria-labelledby="musicians-heading">
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="musicians-heading" className="head">{filtered ? "Matches" : suggested.length ? "Everyone else" : "Everyone"}</h2>
            {(filtered || filters.after) && <Link href="/musicians" className="link font-body text-sm">Clear filters</Link>}
          </div>
          {items.length ? (
            <ul className="slabs mt-3 [--slab:20rem]">
              {items.map((u) => (
                <PlayerCard key={u.id} u={u} plays={[instruments(u.instruments), u.genres.slice(0, 3).join(", ")].filter(Boolean).join("; ")} detail={[u.availableUntil && u.availableUntil >= now && `Available until ${u.availableUntil.toLocaleDateString("en", { month: "short", day: "numeric" })}`, openTo(u.openTo), u.bio].filter(Boolean).join(". ")} />
              ))}
            </ul>
          ) : <EmptyState icon="community" title={filtered ? "No musicians match yet" : viewer ? "Nobody else is here yet" : "No profiles yet"} action={<LinkButton href={filtered ? "/musicians" : "/settings"}>{filtered ? "Browse all musicians" : "Build your profile"}</LinkButton>}>{filtered ? "Try another instrument, a broader search, or leave the genre open. You can also post a collaboration invite." : "Add your instruments, genres and a little about your music so people can find you."}</EmptyState>}
          {(nextCursor || filters.after) && <nav aria-label="Musician pages" className="mt-4 flex flex-wrap gap-2">{filters.after && <LinkButton href={musicianDirectoryHref({ ...filters, after: "" })}>Back to first page</LinkButton>}{nextCursor && <LinkButton href={musicianDirectoryHref({ ...filters, after: nextCursor })} icon="chevron-right">Next musicians</LinkButton>}</nav>}
        </section>}
      </div>
    </>
  );
}
