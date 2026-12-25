import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import Icon, { type IconName } from "@/components/icons/Icon";
import { LinkButton, PageHeader } from "@/components/app/ui";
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
  const [steps, people] = await Promise.all([onboardingSteps(userId), welcomeMusicians(userId)]);

  return (
    <div className="max-w-3xl">
      <PageHeader title="Welcome to Resoniq">Three quick steps so your feed and the people you see fit how you play. Skip any of them; this page stays here.</PageHeader>
      <p className="font-body text-sm text-muted">Getting started: {steps.done} of {steps.total} done</p>
      <ol className="mt-4 divide-y divide-line border-y border-line">
        <Step n={1} title="What do you play?" done={steps.interests}>
          <InterestsStep instruments={steps.instruments} genres={steps.genres} />
        </Step>
        <Step n={2} title="Follow a few musicians" done={steps.follows}>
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
          ) : <p className="font-body text-sm text-muted">No one else is here yet. Invite a bandmate, or check back later.</p>}
          <p className="mt-3 font-body text-sm"><Link className="link" href="/musicians">Find more musicians</Link></p>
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
      <span aria-hidden className={`font-display text-xl font-semibold leading-7 ${done ? "text-success" : "text-muted"}`}>{done ? <Icon name="check" size={20} className="mt-1" /> : n}</span>
      <div className="min-w-0">
        <h2 className="mb-4 font-display text-xl font-semibold leading-7">{title}</h2>
        {children}
      </div>
    </li>
  );
}
