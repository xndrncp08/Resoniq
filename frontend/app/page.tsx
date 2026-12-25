import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { optionalActor } from "@/lib/api";
import { listTones } from "@/lib/tones";
import { AMP_MODELS, CAB_MODELS, EFFECT_TYPES } from "@/lib/studio/patch";
import { compact, LinkButton, Provenance, SectionHead } from "@/components/app/ui";
import SiteLinks from "@/components/app/SiteLinks";
import DemoAmp from "@/components/landing/DemoAmp";
import DeferredExample from "@/components/landing/DeferredExample";
import SiteHeader from "@/components/landing/SiteHeader";
import FeaturedStrip from "@/components/social/FeaturedStrip";
import { ToneRows } from "@/components/tone/ToneRow";

const PLACES = [
  { href: "/studio", title: "Amp Studio", text: `${AMP_MODELS.length} amps, ${CAB_MODELS.length} cabinets and ${EFFECT_TYPES.length} pedals, processed live in your browser. Play through an audio interface, or run a recording through it.` },
  { href: "/riffs", title: "Riffs and songs", text: "Record an idea on your phone or laptop and keep every take. Turn it into a song with chords and lyrics, then into a setlist you can read on stage." },
  { href: "/practice", title: "Practice", text: "A metronome, a looper that slows a recording without changing its pitch, and a tempo ladder for the hard passages. The first two need no account." },
  { href: "/analyze", title: "Song analysis", text: "Upload a recording and get amp, pedal and EQ settings to start from. They're marked as estimates, because that's what they are." },
  { href: "/projects", title: "Projects", text: "Share riffs, songs and listening rooms with the people you write with, and credit everyone when it's released." },
  { href: "/music", title: "Music", text: "Releases from the people here, with who played on them and the tone they used." },
];

export default async function Home() {
  const viewer = await optionalActor();
  const [communities, tones] = await Promise.all([
    prisma.community.findMany({ where: { archivedAt: null }, orderBy: [{ memberCount: "desc" }, { name: "asc" }], take: 6, select: { slug: true, name: true, memberCount: true } }),
    listTones(viewer?.id ?? null, { sort: "popular", cursor: null, limit: 5 }),
  ]);
  return (
    <>
      <SiteHeader signedIn={!!viewer} />
      <main id="main" className="frame space-y-20 pb-20 pt-10 sm:pt-16">
        <section aria-labelledby="hero-title">
          <h1 id="hero-title" className="max-w-[17ch] text-balance font-display text-display-lg font-semibold">Build a tone, record the riff, find people to play with.</h1>
          <p className="mt-4 max-w-[58ch] font-body text-lg text-ink-dim">Resoniq runs in your browser. This amp is the real thing: press play, then turn the knobs.</p>
          <div className="mt-8"><DemoAmp /></div>
          <div className="mt-6 flex flex-wrap items-center gap-2">
            {viewer ? <LinkButton href="/feed" variant="primary" size="lg">Open your feed</LinkButton> : <LinkButton href="/signup" variant="primary" size="lg">Join free</LinkButton>}
            <LinkButton href="/studio" size="lg">Plug in your own guitar</LinkButton>
          </div>
        </section>

        <section aria-labelledby="places-h">
          <h2 id="places-h" className="font-display text-2xl font-semibold">What you can do here</h2>
          <ul className="mt-5 grid gap-x-12 md:grid-cols-2">
            {PLACES.map((p) => (
              <li key={p.href} className="border-t border-line">
                <Link href={p.href} className="group block h-full py-5">
                  <span className="font-display text-lg font-semibold group-hover:underline">{p.title}</span>
                  <span className="mt-1 block max-w-[54ch] font-body text-[15px] text-ink-dim">{p.text}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <FeaturedStrip placement="LANDING" viewerId={viewer?.id ?? null} />

        {tones.items.length > 0 && (
          <section aria-label="Tones">
            <SectionHead title={tones.items.some((t) => t.saveCount > 0) ? "Most saved tones" : "Tones to start from"} href="/tones?sort=popular" label="All tones" />
            <ToneRows tones={tones.items} />
          </section>
        )}

        <section aria-labelledby="honest-h">
          <h2 id="honest-h" className="max-w-[26ch] font-display text-2xl font-semibold">You can always tell where a setting came from.</h2>
          <div className="mb-6 mt-5 grid gap-x-12 gap-y-6 font-body text-[15px] text-ink-dim md:grid-cols-2">
            <div className="border-t border-line pt-4"><Provenance kind="declared" /><p className="mt-1.5 max-w-[54ch]">The player told us: guitar, pedals in order, amp settings, cabinet and mic. As much or as little as they want to share.</p></div>
            <div className="border-t border-line pt-4"><Provenance kind="inferred" /><p className="mt-1.5 max-w-[54ch]">We worked it out from the audio, with a confidence score. It&apos;s never shown as the player&apos;s actual rig.</p></div>
          </div>
          <DeferredExample />
        </section>

        {communities.length > 0 && (
          <section aria-label="Communities">
            <SectionHead title="Communities" href="/c" label="All communities" />
            <ul className="grid gap-x-12 font-body sm:grid-cols-2 lg:grid-cols-3">
              {communities.map((c) => <li key={c.slug} className="border-t border-line"><Link href={`/c/${c.slug}`} className="flex items-baseline justify-between gap-4 py-3 hover:underline"><span className="truncate font-semibold">{c.name}</span><span className="shrink-0 text-[13px] text-muted">{compact(c.memberCount)} member{c.memberCount === 1 ? "" : "s"}</span></Link></li>)}
            </ul>
          </section>
        )}

        {!viewer && (
          <section aria-label="Join" className="flex flex-wrap items-center justify-between gap-x-10 gap-y-4 border-t border-line pt-6">
            <p className="max-w-[56ch] font-body text-ink-dim">Free to join. Your analyses stay private, and tones stay unlisted until you publish them.</p>
            <LinkButton href="/signup" variant="primary" size="lg">Join free</LinkButton>
          </section>
        )}
      </main>
      <SiteLinks className="pb-8" />
    </>
  );
}
