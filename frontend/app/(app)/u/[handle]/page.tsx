import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { optionalActor } from "@/lib/api";
import { getPublicProfile } from "@/lib/profiles";
import { listPosts, musicWhere, PERFORMANCE_WHERE } from "@/lib/posts";
import { getShowcase, type Showcase } from "@/lib/portfolio";
import { OPEN_TO_LABEL } from "@/lib/portfolio-options";
import { patchFromTone } from "@/lib/studio/from-tone";
import { KIND_ICON, KIND_PAINT } from "@/components/tone/gear-icons";
import PostCard from "@/components/social/PostCard";
import SignatureRig from "@/components/social/SignatureRig";
import { listedToneWhere, listTones, savedTones } from "@/lib/tones";
import { INSTRUMENT_LABEL, type Instrument } from "@/lib/instruments";
import { musicianDirectoryHref } from "@/lib/musician-directory";
import Icon from "@/components/icons/Icon";
import { onSet, paintFor, WORLDS } from "@/components/rig/worlds";
import { Avatar, compact, EmptyState, lengthOf, LinkButton, ManagedCreatorBadge, Mark, Tabs, Toolbar } from "@/components/app/ui";
import RichText from "@/components/app/RichText";
import PostFeed from "@/components/social/PostFeed";
import ToggleButton from "@/components/social/ToggleButton";
import ToneList from "@/components/tone/ToneList";
import ProfileMenu from "@/components/social/ProfileMenu";
import CollabActions from "@/components/social/CollabActions";
import { prisma } from "@/lib/prisma";
import { ApiError } from "@/lib/api-error";
import { assertCanReach } from "@/lib/messaging";

type Props = { params: Promise<{ handle: string }>; searchParams: Promise<{ tab?: string }> };

const load = cache(async (handle: string) => {
  const viewer = await optionalActor();
  const profile = await getPublicProfile(handle, viewer?.id ?? null);
  return { viewer, profile, showcase: profile ? await getShowcase(profile.id, viewer?.id ?? null) : null, contact: profile && viewer && !profile.isSelf ? await contactState(viewer.id, profile.id) : null };
});

/** Whether the viewer can message this musician (and why not), an existing conversation, and whether they've blocked them. */
async function contactState(viewerId: string, profileId: string) {
  const key = viewerId < profileId ? `${viewerId}:${profileId}` : `${profileId}:${viewerId}`;
  const [conversation, blocked, reachable] = await Promise.all([
    prisma.conversation.findUnique({ where: { directKey: key }, select: { id: true } }),
    prisma.block.count({ where: { blockerId: viewerId, blockedId: profileId } }),
    assertCanReach(viewerId, profileId).then(() => ({ ok: true as const }), (err) => ({ ok: false as const, reason: err instanceof ApiError ? err.message : "Messaging isn't available." })),
  ]);
  return { conversationId: blocked ? null : conversation?.id ?? null, blocked: blocked > 0, reachable };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { profile } = await load((await params).handle);
  if (!profile) return { title: "Musician not found" };
  const title = `${profile.name ?? `@${profile.handle}`} (@${profile.handle})`;
  const description = profile.bio ?? (profile.genres.length ? `Musician on Resoniq: ${profile.genres.slice(0, 4).join(", ")}` : undefined);
  return { title, description, openGraph: { type: "profile", title, description, username: profile.handle, images: [`/api/og/musician/${profile.handle}`] } };
}

export default async function ProfilePage({ params, searchParams }: Props) {
  const [{ handle }, sp] = await Promise.all([params, searchParams]);
  const { viewer, profile, showcase, contact } = await load(handle);
  if (!profile || !showcase) notFound();
  const tab = sp.tab === "tones" || sp.tab === "performances" || sp.tab === "music" || (sp.tab === "saved" && profile.isSelf) ? sp.tab : "posts";
  const vid = viewer?.id ?? null;

  const facts = [
    profile.location,
    profile.playingSince ? `playing since ${profile.playingSince}` : null,
  ].filter(Boolean).join(", ");

  const signature = showcase.signatureTone && patchFromTone(showcase.signatureTone);

  return (
    <div className="space-y-8">
      {/* Their signature amp's colour, or one of their own. */}
      <header className="band font-body" {...onSet(signature ? WORLDS[signature.patch.amp.model] : paintFor(profile.handle))}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {profile.bannerUrl && <img src={profile.bannerUrl} alt="" className="mb-6 h-32 w-full rounded-lg object-cover sm:h-48" />}
        <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
          <Avatar user={profile} size={112} className="ring-4 ring-current" />
          <div className="min-w-0 flex-1 basis-72">
            <h1 className="title" style={lengthOf(profile.name ?? `@${profile.handle}`)}>{profile.name ?? `@${profile.handle}`}</h1>
            <p className="mt-2 font-body text-[15px] text-muted">@{profile.handle}{facts && `, ${facts}`}{profile.managed && <>, <ManagedCreatorBadge /></>}</p>
            <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 font-body text-[15px] tabular-nums">
              <li><Link href={`/u/${profile.handle}/followers`} className="hover:underline"><strong className="font-semibold">{compact(profile.followerCount)}</strong> <span className="text-muted">followers</span></Link></li>
              <li><Link href={`/u/${profile.handle}/following`} className="hover:underline"><strong className="font-semibold">{compact(profile.followingCount)}</strong> <span className="text-muted">following</span></Link></li>
              <li title="Net votes on their posts and comments"><strong className="font-semibold">{compact(profile.reputation)}</strong> <span className="text-muted">reputation</span></li>
            </ul>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {profile.isSelf ? (
              <LinkButton href="/settings">Edit profile</LinkButton>
            ) : (
              <ToggleButton url={`/api/users/${profile.handle}/follow`} initial={profile.viewerFollows} on="Following" off="Follow" signedIn={!!viewer} />
            )}
            {contact && !contact.blocked && <CollabActions handle={profile.handle} name={profile.name ?? `@${profile.handle}`} conversationId={contact.conversationId} reachable={contact.reachable} />}
            {!profile.isSelf && viewer && <ProfileMenu userId={profile.id} handle={profile.handle} blocked={contact?.blocked} />}
          </div>
        </div>
        {profile.bio && <RichText text={profile.bio} className="mt-5 max-w-[68ch] font-body text-[15px] leading-relaxed text-ink-dim" />}
        {profile.links.length > 0 && (
          <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 font-body text-sm">
            {profile.links.map((l) => <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer nofollow ugc" className="link">{l.label}</a>)}
          </p>
        )}
      </header>

      <div className="grid gap-x-16 gap-y-8 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        <aside aria-label="About" className="space-y-8 lg:order-2">
          <dl className="space-y-3 font-body text-sm">
            {(profile.availableUntil || profile.openTo.length > 0) && (
              <Fact label="Open to">
                {profile.openTo.map((o, i) => <span key={o}>{i > 0 && ", "}<Link href={musicianDirectoryHref({ open: o })} className="hover:underline" aria-label={`Open to ${OPEN_TO_LABEL[o].toLowerCase()}`}>{i ? OPEN_TO_LABEL[o].toLowerCase() : OPEN_TO_LABEL[o]}</Link></span>)}
                {profile.availableUntil && <span className="block">Available for sessions until {new Date(profile.availableUntil).toLocaleDateString("en", { month: "short", day: "numeric" })}{profile.availabilityNote && `. ${profile.availabilityNote}`}</span>}
              </Fact>
            )}
            {profile.instruments.length > 0 && <Fact label="Plays">{profile.instruments.map((i, n) => <span key={i}>{n > 0 && ", "}<Link href={musicianDirectoryHref({ instrument: i as Instrument })} className="hover:underline" aria-label={`Find musicians: ${INSTRUMENT_LABEL[i as Instrument] ?? i}`}>{INSTRUMENT_LABEL[i as Instrument] ?? i}</Link></span>)}</Fact>}
            {profile.genres.length > 0 && <Fact label="Genres">{profile.genres.map((g, n) => <span key={g}>{n > 0 && ", "}<Link href={musicianDirectoryHref({ genre: g })} className="hover:underline" aria-label={`Find musicians playing ${g}`}>{g}</Link></span>)}</Fact>}
            {profile.influences.length > 0 && <Fact label="Influences">{profile.influences.join(", ")}</Fact>}
          </dl>
          {showcase.signatureTone && signature && <SignatureRig tone={{ id: showcase.signatureTone.id, name: showcase.signatureTone.name }} patch={signature.patch} from={signature.from} />}
          {showcase.rig.length > 0 && <RigList rig={showcase.rig} />}
          {profile.highlights.length > 0 && (
            <section aria-labelledby="highlights-h">
              <h2 id="highlights-h" className="mb-2 head">Highlights</h2>
              <ul className="rows border-y border-line">{profile.highlights.map((h) => <li key={h} className="py-2.5 font-body text-sm text-ink-dim">{h}</li>)}</ul>
            </section>
          )}
          {profile.isSelf && <Strength profile={profile} showcase={showcase} />}
        </aside>
        <div className="min-w-0 lg:order-1">
          <Toolbar>
            <Tabs label="Profile" items={[
              { href: `/u/${profile.handle}`, label: "Posts", active: tab === "posts" },
              { href: `/u/${profile.handle}?tab=music`, label: "Music", active: tab === "music" },
              { href: `/u/${profile.handle}?tab=performances`, label: "Performances", active: tab === "performances" },
              { href: `/u/${profile.handle}?tab=tones`, label: "Tones", active: tab === "tones" },
              ...(profile.isSelf ? [{ href: `/u/${profile.handle}?tab=saved`, label: "Saved tones", active: tab === "saved" }] : []),
            ]} />
          </Toolbar>
          {tab === "posts" && (
            <div className="divide-y divide-line">
              {showcase.pinnedPost && (
                <div>
                  <p className="-mb-3 mt-4 flex items-center gap-1.5 font-body text-[13px] text-muted"><Icon name="spotlight" size={14} /> Pinned</p>
                  <PostCard post={showcase.pinnedPost} signedIn={!!viewer} />
                </div>
              )}
              <div><ProfilePosts profileId={profile.id} handle={profile.handle} viewerId={vid} exclude={showcase.pinnedPost?.id} /></div>
            </div>
          )}
          {tab === "music" && <ProfileMusic profileId={profile.id} handle={profile.handle} viewerId={vid} />}
          {tab === "performances" && <ProfilePosts profileId={profile.id} handle={profile.handle} viewerId={vid} performances />}
          {tab === "tones" && <ProfileTones profileId={profile.id} handle={profile.handle} viewerId={vid} isSelf={profile.isSelf} />}
          {tab === "saved" && <SavedTones profileId={profile.id} />}
        </div>
      </div>
    </div>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="grid grid-cols-[84px_minmax(0,1fr)] gap-3"><dt className="text-muted">{label}</dt><dd>{children}</dd></div>;
}

async function ProfilePosts({ profileId, handle, viewerId, performances = false, exclude }: { profileId: string; handle: string; viewerId: string | null; performances?: boolean; exclude?: string }) {
  // The pinned post is shown above the timeline, so it isn't repeated in it.
  const page = await listPosts({ authorId: profileId, ...(performances && PERFORMANCE_WHERE), ...(exclude && { id: { not: exclude } }) }, viewerId, { sort: "new", cursor: null, limit: 12 });
  return (
    <PostFeed
      endpoint={`/api/users/${handle}/posts?sort=new&limit=12${performances ? "&kind=performances" : ""}${exclude ? `&exclude=${exclude}` : ""}`}
      initial={page.items}
      cursor={page.nextCursor}
      signedIn={!!viewerId}
      empty={<EmptyState icon={performances ? "video" : "feed"} title={performances ? "No performances yet" : "No posts yet"} />}
    />
  );
}

/** Finished music: what they published and what they're credited on. */
async function ProfileMusic({ profileId, handle, viewerId }: { profileId: string; handle: string; viewerId: string | null }) {
  const page = await listPosts(musicWhere(profileId), viewerId, { sort: "new", cursor: null, limit: 12 });
  return <PostFeed endpoint={`/api/users/${handle}/posts?sort=new&limit=12&kind=music`} initial={page.items} cursor={page.nextCursor} signedIn={!!viewerId} empty={<EmptyState icon="waveform" title="No music published yet" />} />;
}

/** The gear they play, grouped the way it sits in a signal path. */
function RigList({ rig }: { rig: Showcase["rig"] }) {
  return (
    <section aria-labelledby="rig-h">
      <h2 id="rig-h" className="mb-2 head">Rig</h2>
      <ul className="rows border-y border-line">
        {rig.map(({ gear, note }) => (
          <li key={gear.id}>
            <Link href={`/gear/${gear.slug}`} className="flex items-center gap-3 py-2.5 font-body hover:bg-surface">
              <Mark paint={KIND_PAINT[gear.kind]} icon={KIND_ICON[gear.kind]} />
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold">{gear.brand} {gear.model}</span>
                {note && <span className="block truncate text-[13px] text-muted">{note}</span>}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** For the owner only: what's still missing, each with a link to fix it. */
function Strength({ profile, showcase }: { profile: { bio: string | null; instruments: string[]; genres: string[]; openTo: string[] }; showcase: Showcase }) {
  const steps = [
    { done: profile.instruments.length > 0 && profile.genres.length > 0, label: "Add your instruments and genres" },
    { done: !!profile.bio, label: "Write a short bio" },
    { done: profile.openTo.length > 0, label: "Say what you're open to" },
    { done: showcase.rig.length > 0, label: "List your rig" },
    { done: !!showcase.signatureTone, label: "Choose a signature tone" },
    { done: !!showcase.pinnedPost, label: "Pin your best take" },
  ];
  const left = steps.filter((s) => !s.done);
  if (!left.length) return null;
  return (
    <section aria-labelledby="strength-h">
      <h2 id="strength-h" className="mb-2 head">Finish your profile</h2>
      <ul className="rows border-y border-line">
        {left.map((s) => <li key={s.label}><Link href="/settings" className="flex items-center justify-between py-2.5 font-body text-sm text-ink-dim hover:bg-surface hover:text-ink">{s.label}<Icon name="chevron-right" size={14} /></Link></li>)}
      </ul>
    </section>
  );
}

async function ProfileTones({ profileId, handle, viewerId, isSelf }: { profileId: string; handle: string; viewerId: string | null; isSelf: boolean }) {
  const page = await listTones(viewerId, { sort: "new", authorId: profileId, cursor: null, limit: 18 }, isSelf ? { userId: profileId } : listedToneWhere);
  return <ToneList endpoint={`/api/users/${handle}/tones?limit=18`} initial={page.items} cursor={page.nextCursor} empty={<EmptyState icon="tone" title="No public tones yet" />} />;
}

async function SavedTones({ profileId }: { profileId: string }) {
  const page = await savedTones(profileId, null, 18);
  return <ToneList endpoint="/api/tones/saved?limit=18" initial={page.items} cursor={page.nextCursor} empty={<EmptyState icon="bookmark" title="Nothing saved yet" action={<LinkButton href="/tones">Browse tones</LinkButton>} />} />;
}
