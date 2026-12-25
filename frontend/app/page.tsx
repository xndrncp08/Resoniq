import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { optionalActor } from "@/lib/api";
import { listTones } from "@/lib/tones";
import SiteLinks from "@/components/app/SiteLinks";
import Bar from "@/components/landing/Bar";
import DeferredExample from "@/components/landing/DeferredExample";
import Journey from "@/components/landing/Journey";
import LastString from "@/components/landing/LastString";
import Poster from "@/components/landing/Poster";
import Setlist from "@/components/landing/Setlist";
import { Sound } from "@/components/landing/Sound";
import ToneWall from "@/components/landing/ToneWall";
import { SETS } from "@/components/landing/worlds";
import FeaturedStrip from "@/components/social/FeaturedStrip";
import "@/components/landing/landing.css";

export default async function Home() {
  const viewer = await optionalActor();
  const [communities, tones] = await Promise.all([
    prisma.community.findMany({ where: { archivedAt: null }, orderBy: [{ memberCount: "desc" }, { name: "asc" }], take: 8, select: { slug: true, name: true } }),
    listTones(viewer?.id ?? null, { sort: "popular", cursor: null, limit: 24 }),
  ]);
  return (
    <div className="landing">
      <Bar signedIn={!!viewer} />
      <Sound>
        <main id="main">
          <Journey signedIn={!!viewer} />
          <Setlist />

          <section aria-labelledby="tones-h" className="floor floor-tones">
            <h2 id="tones-h" className="floor-h">Or start from a tone</h2>
            {tones.items.length > 0 && <ToneWall tones={tones.items} count={6} />}
            <div className="floor-row">
              <Link href="/tones?sort=popular" className="cta">See every tone</Link>
              <p>Every one says where its settings came from: the player told us, we worked them out from the audio, or we wrote them as a starting point. We never pass one off as another.</p>
            </div>
          </section>

          <section aria-labelledby="chase-h" className="floor">
            <h2 id="chase-h" className="floor-h">Or chase one off a record</h2>
            <p className="floor-lede">Upload a recording and Resoniq works out an amp, pedals and settings to start from. They&apos;re estimates, so every one can be changed.</p>
            <DeferredExample />
          </section>

          <div className="floor empty:hidden"><FeaturedStrip placement="LANDING" viewerId={viewer?.id ?? null} /></div>

          {communities.length > 0 && (
            <section aria-labelledby="rooms-h" className="floor">
              <h2 id="rooms-h" className="floor-h">Find your lot</h2>
              <ul className="crowd">
                {communities.map((c) => <li key={c.slug}><Link href={`/c/${c.slug}`}>{c.name}</Link></li>)}
                <li><Link href="/c" className="crowd-all">All communities</Link></li>
              </ul>
            </section>
          )}

          <section aria-labelledby="end-h" className="finale" style={{ background: SETS[0] }}>
            <LastString />
            <Poster id="end-h" lines={["Your turn."]} className="poster-end" />
            <div className="finale-row">
              <p className="lede">{viewer ? "Your rig is where you left it." : "Free to join. Your recordings and analyses stay private, and nothing is public until you publish it."}</p>
              <div className="flex flex-wrap gap-3">
                {viewer ? <Link href="/feed" className="cta">Open your feed</Link> : <Link href="/signup" className="cta">Join free</Link>}
                <Link href="/studio" className="cta cta-line">Plug in your own guitar</Link>
              </div>
            </div>
          </section>
        </main>
      </Sound>
      <SiteLinks className="landing-links pb-8" />
    </div>
  );
}
