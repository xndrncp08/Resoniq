import Link from "next/link";
import { Avatar, compact, Mark, SectionHead } from "@/components/app/ui";
import { paintFor } from "@/components/rig/worlds";
import { joinedCommunities, playMates, suggestedCommunities } from "@/lib/discovery";
import { INSTRUMENT_LABEL, type Instrument } from "@/lib/instruments";

const ROW = "-mx-2 flex items-center gap-3 rounded-md px-2 py-1.5 font-body hover:bg-surface";

function CommunityLinks({ title, items }: { title: string; items: { id: string; slug: string; name: string; memberCount: number }[] }) {
  return (
    <section>
      <SectionHead title={title} href="/c" />
      <ul>
        {items.map((c) => (
          <li key={c.id}>
            <Link href={`/c/${c.slug}`} className={ROW}>
              <Mark paint={paintFor(c.slug)} letter={c.name} size={34} />
              <span className="min-w-0 flex-1 truncate text-sm font-semibold">{c.name}</span>
              <span className="shrink-0 text-[13px] tabular-nums text-muted">{compact(c.memberCount)} member{c.memberCount === 1 ? "" : "s"}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** People and places, beside the feed on wide screens: players who fit, the communities you're in, and more to join. */
export default async function SideRail({ viewerId }: { viewerId: string | null }) {
  const [communities, joined, mates] = await Promise.all([suggestedCommunities(viewerId, 5), viewerId ? joinedCommunities(viewerId) : null, viewerId ? playMates(viewerId, 4) : null]);
  return (
    <aside aria-label="Suggestions" className="hidden w-[280px] shrink-0 space-y-10 pt-2 lg:block">
      {mates && mates.items.length > 0 && (
        <section>
          <SectionHead title="Players for you" href="/musicians" />
          <ul>
            {mates.items.map((m) => (
              <li key={m.id}>
                <Link href={`/u/${m.handle}`} className={ROW}>
                  <Avatar user={m} size={34} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{m.name ?? m.handle}</span>
                    <span className="block truncate text-[13px] text-muted">{[...m.why.plays.map((i) => INSTRUMENT_LABEL[i as Instrument] ?? i), m.why.genres[0]].filter(Boolean).join(", ")}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {joined && joined.length > 0 && <CommunityLinks title="Your communities" items={joined} />}
      {communities.length > 0 && <CommunityLinks title={joined?.length ? "More communities" : "Communities"} items={communities} />}
    </aside>
  );
}
