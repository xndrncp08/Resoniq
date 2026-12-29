import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import Icon, { type IconName } from "@/components/icons/Icon";
import { LinkButton, Mark, PageHeader } from "@/components/app/ui";
import { paintFor } from "@/components/rig/worlds";
import { joinedCommunities, suggestedCommunities } from "@/lib/discovery";
import InterestsStep from "@/components/onboarding/InterestsStep";
import MusicianRow from "@/components/social/MusicianRow";
import ToggleButton from "@/components/social/ToggleButton";
import { onboardingSteps, welcomeMusicians } from "@/lib/onboarding";
import { requirePageUserId } from "@/lib/session";

export const metadata: Metadata = { title: "Welcome", robots: { index: false } };

const FIRST_THINGS: { href: string; icon: IconName; title: string; body: string }[] = [
  { href: "/riffs", icon: "mic", title: "Record a riff", body: "Catch an idea on your phone or laptop mic. It stays private until you share it." },
  { href: "/studio", icon: "amp", title: "Dial in a tone", body: "Build a rig in Amp Studio and play through it, then save it." },
  { href: "/new?prompt=progress", icon: "edit", title: "Say hello", body: "Post what you're working on or ask for a second pair of ears." },
];

export default async function WelcomePage() {
  const userId = await requirePageUserId("/welcome");
  const [steps, people, joined, communities] = await Promise.all([onboardingSteps(userId), welcomeMusicians(userId), joinedCommunities(userId, 4), suggestedCommunities(userId, 4)]);
  // With nobody to follow yet, joining a community is the way in.
  const places = [...joined.map((c) => ({ ...c, joined: true })), ...communities.map((c) => ({ ...c, joined: false }))].slice(0, people.length > 3 ? 3 : 5);

  return (
    <div className="max-w-3xl">
      <PageHeader title="Welcome to Resoniq">Three quick steps so your feed and the people you see fit how you play. Skip any of them; this page stays here.</PageHeader>
      <p className="font-body text-sm text-muted">Getting started: {steps.done} of {steps.total} done</p>
      <ol className="mt-4 divide-y divide-line border-y border-line">
        <Step n={1} title="What do you play?" done={steps.interests}>
          <InterestsStep instruments={steps.instruments} genres={steps.genres} />
        </Step>
        <Step n={2} title="Find your people" done={steps.follows}>
          {people.length ? (
            <ul className="rows">
              {people.map((u) => (
                <li key={u.id} className="flex items-center gap-2">
                  <div className="min-w-0 flex-1"><MusicianRow u={u} /></div>
                  {u.shared.length > 0 && <span className="hidden font-body text-[13px] text-muted sm:inline">Also into {u.shared.slice(0, 2).join(", ")}</span>}
                  <ToggleButton url={`/api/users/${u.handle}/follow`} initial={u.viewerFollows} on="Following" off="Follow" signedIn size="sm" />
                </li>
              ))}
            </ul>
          ) : null}
          {places.length > 0 && (
            <ul className="rows font-body">
              {places.map((c) => (
                <li key={c.id} className="flex items-center gap-3 py-2.5">
                  <Mark paint={paintFor(c.slug)} letter={c.name} />
                  <span className="min-w-0 flex-1"><Link href={`/c/${c.slug}`} className="name block truncate hover:underline">{c.name}</Link><span className="line-clamp-1 text-[13px] text-muted">{c.description}</span></span>
                  <ToggleButton url={`/api/communities/${c.slug}/membership`} initial={c.joined} on="Joined" off="Join" signedIn size="sm" />
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 flex flex-wrap gap-x-5 font-body text-sm">{people.length > 0 && <Link className="link" href="/musicians">More musicians</Link>}<Link className="link" href="/c">All communities</Link></p>
        </Step>
        <Step n={3} title="Make your first thing" done={steps.created}>
          <ul className="rows font-body">
            {FIRST_THINGS.map((t) => (
              <li key={t.href}>
                <Link href={t.href} className="flex items-center gap-4 py-3 hover:bg-surface">
                  <Icon name={t.icon} size={20} className="shrink-0 text-muted" />
                  <span className="min-w-0 flex-1"><span className="block font-semibold">{t.title}</span><span className="block text-sm text-muted">{t.body}</span></span>
                  <Icon name="chevron-right" size={18} className="shrink-0 text-muted" />
                </Link>
              </li>
            ))}
          </ul>
        </Step>
      </ol>
      <div className="mt-6 flex flex-wrap items-center gap-4">
        <LinkButton href="/feed" variant="primary">{steps.done === steps.total ? "Go to your feed" : "Go to the feed"}</LinkButton>
        <Link href="/music" className="link font-body text-sm">Listen to new music first</Link>
      </div>
    </div>
  );
}

function Step({ n, title, done, children }: { n: number; title: string; done: boolean; children: ReactNode }) {
  return (
    <li className="grid gap-x-6 gap-y-4 py-7 sm:grid-cols-[2rem_minmax(0,1fr)]" aria-label={`Step ${n}: ${title}${done ? " (done)" : ""}`}>
      <span aria-hidden className={`head leading-7 ${done ? "text-success" : "text-muted"}`}>{done ? <Icon name="check" size={20} className="mt-1" /> : n}</span>
      <div className="min-w-0">
        <h2 className="mb-4 head leading-7">{title}</h2>
        {children}
      </div>
    </li>
  );
}
