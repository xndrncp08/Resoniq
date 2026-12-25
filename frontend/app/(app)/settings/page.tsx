import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { requirePageActor } from "@/lib/session";
import { isSuspended } from "@/lib/authz";
import { mediaCapabilities } from "@/lib/hosting";
import { PageHeader } from "@/components/app/ui";
import { DangerZone, ProfileForm } from "@/components/social/SettingsForms";
import { MusicianshipForm, RigBuilder } from "@/components/social/PortfolioForm";
import { getRig } from "@/lib/portfolio";
import { isOpenTo } from "@/lib/portfolio-options";
import { ResendVerification } from "@/components/auth/TokenForms";
import { mailConfigured } from "@/lib/mailer";
import { CookieSettingsButton } from "@/components/consent/Consent";
import MessagingSettings from "@/components/social/MessagingSettings";
import { AUTHOR_SELECT } from "@/lib/profiles";

export const metadata: Metadata = { title: "Settings" };

const SECTIONS = [["profile", "Profile"], ["musicianship", "Musicianship"], ["rig", "Rig"], ["account", "Sign-in"], ["messages", "Messages"], ["privacy", "Privacy"]] as const;

export default async function SettingsPage() {
  const actor = await requirePageActor("/settings");
  const u = await prisma.user.findUniqueOrThrow({
    where: { id: actor.id },
    select: { handle: true, name: true, image: true, bannerUrl: true, bio: true, instruments: true, genres: true, links: true, email: true, emailVerified: true, passwordHash: true, createdAt: true, uploadedImage: true, providerImage: true, location: true, openTo: true, influences: true, pinnedPostId: true, signatureToneId: true, availableUntil: true, availabilityNote: true, playingSince: true, highlights: true, dmPolicy: true },
  });
  // What can be pinned: their own public, credited tones and their recent published posts.
  const [tones, posts, rig, blocks] = await Promise.all([
    prisma.tone.findMany({ where: { userId: actor.id, visibility: "PUBLIC", anonymous: false }, orderBy: { updatedAt: "desc" }, take: 50, select: { id: true, name: true } }),
    prisma.post.findMany({ where: { authorId: actor.id, status: "PUBLISHED" }, orderBy: { createdAt: "desc" }, take: 30, select: { id: true, title: true, body: true, createdAt: true } }),
    getRig(actor.id),
    prisma.block.findMany({ where: { blockerId: actor.id }, orderBy: { createdAt: "desc" }, take: 100, select: { blocked: { select: AUTHOR_SELECT } } }),
  ]);
  const links = Array.isArray(u.links) ? (u.links as { label: string; url: string }[]) : [];
  return (
    <>
      <PageHeader title="Settings" />
      <div className="grid gap-x-14 lg:grid-cols-[160px_minmax(0,760px)]">
        <nav aria-label="Settings sections" className="scrollbar-none sticky top-14 z-30 -mx-4 flex gap-1 self-start overflow-x-auto border-b border-line bg-bg px-1 py-2 font-body text-sm lg:top-20 lg:mx-0 lg:flex-col lg:border-0 lg:p-0">
          {SECTIONS.map(([id, label]) => <a key={id} href={`#${id}`} className="shrink-0 rounded-md px-3 py-2 text-ink-dim hover:bg-surface-2 hover:text-ink lg:-ml-3">{label}</a>)}
        </nav>
        <div className="divide-y divide-line [&>*]:py-10 [&>*:first-child]:pt-6 lg:[&>*:first-child]:pt-0">
          {isSuspended(actor) && (
            <p className="font-body text-sm text-amber">
              Your account is suspended{actor.suspendedUntil ? ` until ${actor.suspendedUntil.toISOString().slice(0, 10)}` : ""}. You can still browse. <a href="/appeals?type=ACCOUNT" className="underline">Appeal</a>
            </p>
          )}
          <Section id="profile" title="Profile">
            <ProfileForm
              // Only profile fields reach the browser (never the email, hash or verification state).
              initial={{ handle: u.handle, name: u.name, image: u.image, bannerUrl: u.bannerUrl, bio: u.bio, instruments: u.instruments, genres: u.genres, links }}
              avatarSources={{ upload: u.uploadedImage, google: u.providerImage }}
              imagesEnabled={(await mediaCapabilities()).images}
            />
          </Section>
          <Section id="musicianship" title="Musicianship" note="What you're up for, and the work you lead with.">
            <MusicianshipForm
              initial={{ location: u.location, openTo: u.openTo.filter(isOpenTo), influences: u.influences, pinnedPostId: u.pinnedPostId, signatureToneId: u.signatureToneId, availableUntil: u.availableUntil && u.availableUntil >= new Date() ? u.availableUntil.toISOString().slice(0, 10) : null, availabilityNote: u.availabilityNote, playingSince: u.playingSince, highlights: u.highlights }}
              tones={tones.map((t) => ({ id: t.id, label: t.name }))}
              posts={posts.map((p) => ({ id: p.id, label: `${(p.title || p.body || "Media post").replace(/\s+/g, " ").slice(0, 60)}, ${p.createdAt.toLocaleDateString("en", { month: "short", day: "numeric" })}` }))}
            />
          </Section>
          <Section id="rig" title="Your rig" note="The gear you play, shown on your profile.">
            <RigBuilder initial={rig} />
          </Section>
          <Section id="account" title="Sign-in">
            <div className="space-y-2 font-body text-[15px]">
              <p>{u.email ?? "No email"} {u.email && (u.emailVerified ? <span className="text-sm text-success">Verified</span> : <span className="text-sm text-amber">Not verified</span>)}</p>
              {u.email && !u.emailVerified && u.passwordHash && mailConfigured() && <ResendVerification />}
              {u.passwordHash && <p className="text-sm text-muted">Forgot your password? <a href="/forgot" className="link">Reset it by email</a>. That signs you out everywhere.</p>}
              <p className="text-sm text-muted">Member since {u.createdAt.toLocaleDateString("en", { month: "long", year: "numeric" })}. Your email never appears on your profile.</p>
            </div>
          </Section>
          <Section id="messages" title="Messages">
            <MessagingSettings initial={u.dmPolicy} blocked={blocks.map((b) => ({ id: b.blocked.id, handle: b.blocked.handle, name: b.blocked.name, image: b.blocked.image }))} />
          </Section>
          <Section id="privacy" title="Privacy">
            <ul className="space-y-2 font-body text-[15px] text-ink-dim">
              <li>Tones start unlisted: anyone with the link can view them, and they stay out of search until you make them public.</li>
              <li>Audio you analyze stays private to you. Sharing a tone shares its settings, not the recording.</li>
              <li>Photos are re-encoded on upload, which removes location and camera data.</li>
            </ul>
            <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 font-body text-sm">
              <CookieSettingsButton className="h-10 rounded-md bg-surface-2 px-4 font-semibold text-ink hover:bg-surface-3" />
              <Link href="/cookies" className="link">Cookie policy</Link>
            </div>
          </Section>
          <DangerZone handle={u.handle} hasPassword={!!u.passwordHash} />
        </div>
      </div>
    </>
  );
}

function Section({ id, title, note, children }: { id: string; title: string; note?: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`} className="font-display text-xl font-semibold">{title}</h2>
      {note && <p className="mt-0.5 font-body text-sm text-muted">{note}</p>}
      <div className="mt-5">{children}</div>
    </section>
  );
}
