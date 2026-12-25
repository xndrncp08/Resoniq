import type { Metadata } from "next";
import Link from "next/link";
import { cache } from "react";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { optionalActor } from "@/lib/api";
import { GENERATED_DISCLOSURE, getTone } from "@/lib/tones";
import { listPosts } from "@/lib/posts";
import { onSet, WORLDS } from "@/components/rig/worlds";
import ListenButton from "@/components/tone/ListenButton";
import { AmpPicture } from "@/components/tone/ToneTile";
import { Avatar, compact, lengthOf, LinkButton, ManagedCreatorBadge, Provenance, TimeAgo } from "@/components/app/ui";
import RecipeSummary from "@/components/tone/RecipeSummary";
import { AmpPanel, Pedalboard } from "@/components/tone/InferredPanels";
import RigBoard from "@/components/tone/rig/RigBoard";
import ToneActions from "@/components/tone/ToneActions";
import ToneDnaPanel from "@/components/tone/ToneDnaPanel";
import ToneHistory from "@/components/tone/ToneHistory";
import { dnaFromPatch, measuredCharacter } from "@/lib/tone-dna";
import { patchFromTone } from "@/lib/studio/from-tone";
import type { EngineAnalysis } from "@/types/engine";
import TankGPanel from "@/components/tone/TankGPanel";
import PostCard from "@/components/social/PostCard";
import { AmpFace } from "@/components/studio/hardware";
import { AMP_DESIGNS, CAB_DESIGNS } from "@/lib/studio/patch";
import { chainText } from "@/lib/tone-chain";

type Props = { params: Promise<{ id: string }> };

const load = cache(async (id: string) => {
  const viewer = await optionalActor();
  return { viewer, tone: await getTone(id, viewer?.id ?? null) };
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { tone } = await load((await params).id);
  if (!tone) return { title: "Tone not found", robots: { index: false } };
  return {
    title: `${tone.name} tone`,
    description: tone.description ?? tone.inferred?.recipeDescription ?? (tone.anonymous ? "A tone on Resoniq" : `A tone by @${tone.author.handle} on Resoniq`),
    // Only public tones are meant to be found; unlisted ones are shared by link.
    robots: tone.visibility === "PUBLIC" ? undefined : { index: false, follow: false },
    openGraph: { images: [`/api/og/tone/${tone.id}`] },
  };
}

export default async function TonePage({ params }: Props) {
  const { id } = await params;
  const { viewer, tone } = await load(id);
  if (!tone) notFound();
  const heardIn = await listPosts({ toneId: tone.id }, viewer?.id ?? null, { sort: "top", window: "all", cursor: null, limit: 3 });
  // songId is only set for the owner (the audio and its analysis stay private to them).
  const song = tone.songId ? await prisma.song.findUnique({ where: { id: tone.songId }, select: { title: true, analysisData: true } }) : null;
  const songTitle = song?.title;
  const measured = measuredCharacter(song?.analysisData as EngineAnalysis | null);
  const { patch, from } = patchFromTone(tone);
  const dna = dnaFromPatch(patch);
  const inferred = tone.inferred;
  const generated = tone.origin === "generated";

  const amp = AMP_DESIGNS[patch.amp.model];
  // First when there is a rig to read; after the Studio's settings when there isn't.
  const rig = (
    <section id="rig" aria-labelledby="declared-h">
      <h2 id="declared-h" className="mb-3 head">{generated ? "Suggested rig" : "Rig"}</h2>
      {tone.declared ? (
        <RigBoard rig={tone.declared} />
      ) : (
        <p className="font-body text-[15px] text-muted">
          The creator hasn&apos;t declared their gear for this tone.{tone.viewer.isOwner && <> <Link href={`/t/${tone.id}/edit`} className="link">Add your rig</Link> so others can see what you actually played.</>}
        </p>
      )}
    </section>
  );

  return (
    <div className="space-y-12">
      <header className="band font-body" {...onSet(WORLDS[patch.amp.model])}>
        <h1 className="title" style={lengthOf(tone.name)}>{tone.name}</h1>
        <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 font-body text-sm text-muted">
          {tone.anonymous ? (
            <span className="text-ink">{tone.author.name}</span>
          ) : (
            <Link href={`/u/${tone.author.handle}`} className="flex items-center gap-2 text-[15px] font-bold text-ink hover:underline"><Avatar user={tone.author} size={28} className="ring-2 ring-ink" /> {tone.author.name ?? `@${tone.author.handle}`}</Link>
          )}
          {tone.author.managedCreator && <ManagedCreatorBadge />}
          {generated ? <Provenance kind="generated" /> : tone.declared && <Provenance kind="declared" />}
          {inferred && <Provenance kind="inferred" edited={tone.recipeEdited} />}
          <span className="tabular-nums">{compact(tone.saveCount)} saves, {compact(tone.remixCount)} remixes</span>
          <span>Updated <TimeAgo iso={tone.updatedAt} /></span>
        </p>
        {tone.remixOf && (
          <p className="mt-2 font-body text-sm text-muted">
            Remixed from <Link href={`/t/${tone.remixOf.id}`} className="link">{tone.remixOf.name}</Link> by {tone.remixOf.anonymous ? tone.remixOf.author.name : <Link href={`/u/${tone.remixOf.author.handle}`} className="text-ink hover:underline">@{tone.remixOf.author.handle}</Link>}
          </p>
        )}
        {tone.description && <p className="mt-4 max-w-[68ch] whitespace-pre-wrap font-body text-[15px] leading-relaxed text-ink-dim">{tone.description}</p>}
        {generated && !tone.description?.includes(GENERATED_DISCLOSURE) && <p className="mt-3 max-w-[68ch] font-body text-sm text-amber">{GENERATED_DISCLOSURE}</p>}
        <div className="mt-6 flex flex-wrap items-start gap-2">
          <ListenButton id={tone.id} name={tone.name} patch={patch} label />
          <ToneActions id={tone.id} name={tone.name} isOwner={tone.viewer.isOwner} saved={tone.viewer.saved} visibility={tone.visibility} signedIn={!!viewer} />
          {generated && tone.visibility === "PUBLIC" && viewer && <LinkButton href={`/new?tone=${tone.id}&category=TONE_COMPARISON`}>Discuss this tone</LinkButton>}
        </div>
        <AmpPicture model={patch.amp.model} className="band-amp" />
      </header>

      {tone.declared && rig}

      {tone.declared?.device && <TankGPanel toneId={tone.id} rig={tone.declared} />}

      {inferred && (
        <section aria-labelledby="inferred-h">
          <h2 id="inferred-h" className="head">What Resoniq heard</h2>
          <p className="mb-4 mt-1 max-w-[68ch] font-body text-sm text-muted">
            Estimated from the recording{songTitle ? ` “${songTitle}”` : ""}: a closest-match starting point with heuristic confidence, not a verified rig.
            {tone.recipeEdited && " The creator adjusted these settings after the analysis."}
          </p>
          <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
            <AmpPanel amp={inferred.amp} cabinet={inferred.cabinet} pickup={inferred.pickup} />
            <RecipeSummary recipe={inferred} />
          </div>
          {inferred.pedalboard.length > 0 && <div className="mt-6"><h3 className="label-engraved mb-3">Pedals</h3><Pedalboard pedals={inferred.pedalboard} /></div>}
        </section>
      )}

      <section aria-labelledby="studio-h">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4">
          <h2 id="studio-h" className="head">In Amp Studio</h2>
          <Link href={`/studio?tone=${tone.id}`} className="link font-body text-sm">Play it</Link>
        </div>
        <div className="max-w-3xl"><AmpFace model={patch.amp.model} amp={patch.amp} knobs={amp.knobs} switches={amp.switches} powered readOnly /></div>
        <p className="mt-3 max-w-[68ch] font-body text-sm text-muted">{from === "studio" ? <>As saved in the Studio: {chainText({ declared: null, inferred: null, studio: patch })}, through the {CAB_DESIGNS[patch.cab.model].name}.</> : <>The nearest Studio amp at this tone&apos;s settings: {amp.name}.</>}</p>
      </section>

      {!tone.declared && rig}

      <section aria-labelledby="dna-h">
        <h2 id="dna-h" className="mb-3 head">Character</h2>
        <ToneDnaPanel toneId={tone.id} initialDna={dna} measured={measured} />
      </section>

      {tone.viewer.isOwner && viewer && (
        <section aria-labelledby="history-h">
          <h2 id="history-h" className="head">History</h2>
          <p className="mb-3 mt-1 font-body text-sm text-muted">Every saved change. Only you can see this.</p>
          <ToneHistory userId={viewer.id} toneId={tone.id} />
        </section>
      )}

      {heardIn.items.length > 0 && (
        <section aria-labelledby="heard-h">
          <h2 id="heard-h" className="mb-3 head">{generated ? "Discussions" : "Heard in"}</h2>
          <div className="max-w-[720px] divide-y divide-line border-t border-line">{heardIn.items.map((p) => <PostCard key={p.id} post={p} signedIn={!!viewer} />)}</div>
        </section>
      )}
    </div>
  );
}
