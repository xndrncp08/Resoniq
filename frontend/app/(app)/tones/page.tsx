import type { Metadata } from "next";
import { optionalActor } from "@/lib/api";
import { listTones, parseToneGenre, parseToneSource, soundPoints, TONE_GENRES, tonesNear } from "@/lib/tones";
import { parseSpot, spotParam } from "@/lib/sound-map";
import { patchFromTone } from "@/lib/studio/from-tone";
import SoundMap from "@/components/tone/SoundMap";
import Icon from "@/components/icons/Icon";
import { EmptyState, LinkButton, PageHeader, Toolbar } from "@/components/app/ui";
import LinkSelect from "@/components/app/LinkSelect";
import ToneList from "@/components/tone/ToneList";

export const metadata: Metadata = { title: "Tones", description: "Guitar and bass tones shared by musicians: declared rigs, signal chains and analysis recipes." };

export default async function TonesPage({ searchParams }: { searchParams: Promise<{ sort?: string; instrument?: string; q?: string; source?: string; genre?: string; sound?: string }> }) {
  const sp = await searchParams;
  const viewer = await optionalActor();
  const sort = sp.sort === "popular" ? "popular" : "new";
  const instrument = sp.instrument === "GUITAR" || sp.instrument === "BASS" ? sp.instrument : undefined;
  const q = sp.q?.trim().slice(0, 80) || undefined;
  const source = parseToneSource(sp.source);
  const genre = parseToneGenre(sp.genre);
  const spot = parseSpot(sp.sound) ?? null;
  const filters = { instrument, q, source, genre } as const;
  const query = { sort, ...filters, cursor: null, limit: 20 } as const;
  const [points, page] = spot
    ? await soundPoints(filters).then(async (all) => [all, await tonesNear(viewer?.id ?? null, { ...query, near: spot }, all)] as const)
    : await Promise.all([soundPoints(filters), listTones(viewer?.id ?? null, query)]);
  const sound = spot ? spotParam(spot) : undefined;
  const params = (o: Record<string, string | undefined> = {}) =>
    new URLSearchParams(Object.entries({ sort, ...filters, sound, ...o }).filter((e): e is [string, string] => !!e[1]));
  const qs = (o: Record<string, string | undefined>) => `/tones?${params(o)}`;
  const filtered = !!(q || instrument || source || genre);
  const first = page.items[0];
  return (
    <div>
      <PageHeader title="Tones" actions={<><LinkButton href="/analyze">Analyze a song</LinkButton><LinkButton href="/tones/new" variant="primary">Share a rig</LinkButton></>}>
        Amp and pedal settings from members, from recordings, and from Resoniq.
      </PageHeader>
      <SoundMap points={points} spot={spot} nearest={first ? { name: first.name, patch: patchFromTone(first).patch } : null} query={params({ sound: undefined }).toString()} />
      <Toolbar className="pb-2">
        <form action="/tones" role="search" className="relative w-full sm:w-72">
          <input type="hidden" name="sort" value={sort} />
          {instrument && <input type="hidden" name="instrument" value={instrument} />}
          {source && <input type="hidden" name="source" value={source} />}
          {genre && <input type="hidden" name="genre" value={genre} />}
          {sound && <input type="hidden" name="sound" value={sound} />}
          <Icon name="search" size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <label className="sr-only" htmlFor="tq">Search tones</label>
          <input id="tq" name="q" defaultValue={q} placeholder="Artist, style, amp or pedal" className="panel-inset h-10 w-full rounded-md pl-9 pr-3 font-body text-[15px]" />
        </form>
        <div className="flex flex-wrap gap-x-4">
          <LinkSelect label="Instrument" items={[{ href: qs({ instrument: undefined }), label: "Any", active: !instrument }, { href: qs({ instrument: "GUITAR" }), label: "Guitar", active: instrument === "GUITAR" }, { href: qs({ instrument: "BASS" }), label: "Bass", active: instrument === "BASS" }]} />
          <LinkSelect label="Genre" items={[undefined, ...TONE_GENRES].map((g) => ({ href: qs({ genre: g }), label: g ? g[0].toUpperCase() + g.slice(1) : "Any", active: genre === g }))} />
          <LinkSelect label="From" items={[{ href: qs({ source: undefined }), label: "Everyone", active: !source }, { href: qs({ source: "members" }), label: "Members", active: source === "members" }, { href: qs({ source: "generated" }), label: "Resoniq", active: source === "generated" }]} />
          {!spot && <LinkSelect label="Sort" items={[{ href: qs({ sort: "new" }), label: "Newest", active: sort === "new" }, { href: qs({ sort: "popular" }), label: "Most saved", active: sort === "popular" }]} />}
        </div>
      </Toolbar>
      <ToneList
        key={params().toString()}
        endpoint={`/api/tones/public?${params({ limit: "20" })}`}
        initial={page.items}
        cursor={page.nextCursor}
        empty={<EmptyState icon="tone" title={filtered ? "No tones match these filters" : "No public tones yet"} action={<LinkButton href={filtered ? "/tones" : "/tones/new"} variant="primary">{filtered ? "Clear filters" : "Share a rig"}</LinkButton>}>{filtered ? "Try a broader search, or clear the filters." : "Share a sound that other musicians can build on."}</EmptyState>}
      />
    </div>
  );
}
