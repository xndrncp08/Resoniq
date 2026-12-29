import type { Metadata } from "next";
import Link from "next/link";
import { optionalActor } from "@/lib/api";
import { listRiffs } from "@/lib/riffs/service";
import { listCanvases } from "@/lib/canvas/service";
import { listProjects, STAGE_LABEL } from "@/lib/projects";
import { listSetlists, nextShow } from "@/lib/setlists";
import { bestClean } from "@/lib/practice";
import { listPassages } from "@/lib/practice-ladder";
import { daysBetween, inDays, localDay } from "@/lib/local-day";
import { showReadiness } from "@/lib/today";
import { WORK_PAINT as PAINT } from "@/lib/work";
import NewRiffButton from "@/components/riffs/NewRiffButton";
import Icon, { type IconName } from "@/components/icons/Icon";
import DateBlock from "@/components/gigs/DateBlock";
import { painted } from "@/components/rig/worlds";
import { LinkButton, Mark, PageHeader, SectionHead, TimeAgo } from "@/components/app/ui";

export const metadata: Metadata = { title: "Workspace" };

const RECENT = 12;
const TOOLS: { href: string; name: string; kind: keyof typeof PAINT; icon: IconName; what: string }[] = [
  { href: "/riffs", name: "Riffs", kind: "Riff", icon: "mic", what: "Record an idea and keep every take." },
  { href: "/write", name: "Songs", kind: "Song", icon: "edit", what: "Lyrics, chords, sections and arrangement." },
  { href: "/projects", name: "Projects", kind: "Project", icon: "users", what: "Work on a song with other musicians." },
  { href: "/gigs", name: "Setlists", kind: "Setlist", icon: "sort", what: "Plan the show, then run it from the stage view." },
  { href: "/practice", name: "Practice", kind: "Practice", icon: "clock", what: "Metronome, looper and passages to work up to speed." },
];

/** What you were working on, whichever tool it's in, newest first. */
export default async function WorkspacePage() {
  const viewer = await optionalActor();
  const day = await localDay();
  const [riffs, songs, projects, setlists, passages, next] = viewer
    ? await Promise.all([listRiffs(viewer.id, { latest: RECENT }), listCanvases(viewer.id, { latest: RECENT }), listProjects(viewer.id, undefined, RECENT), listSetlists(viewer.id, RECENT), listPassages(viewer.id), nextShow(viewer.id, day)])
    : [[], [], [], [], [], null];
  const recent = [
    ...riffs.map((r) => ({ href: `/riffs/${r.id}`, name: r.title, kind: "Riff" as const, icon: "mic" as const, facts: [r.key, r.bpm && `${r.bpm} BPM`, `${r.takes} ${r.takes === 1 ? "take" : "takes"}`], at: r.updatedAt })),
    ...songs.map((s) => ({ href: `/write/${s.id}`, name: s.title, kind: "Song" as const, icon: "edit" as const, facts: [s.key, `${s.sections} ${s.sections === 1 ? "section" : "sections"}`], at: s.updatedAt })),
    ...projects.map((p) => ({ href: `/messages/${p.id}`, name: p.title ?? "Untitled project", kind: "Project" as const, icon: "users" as const, facts: [STAGE_LABEL[p.stage]], at: p.lastActivity })),
    ...setlists.map((s) => ({ href: `/gigs/${s.id}`, name: s.name, kind: "Setlist" as const, icon: "sort" as const, facts: [`${s.songs} ${s.songs === 1 ? "song" : "songs"}`, s.venue], at: s.updatedAt })),
    ...passages.map((p) => ({ href: `/practice?passage=${p.id}`, name: p.title, kind: "Practice" as const, icon: "clock" as const, facts: [bestClean(p.takes) ? `Clean at ${bestClean(p.takes)}, aiming for ${p.targetBpm}` : `Aiming for ${p.targetBpm}`], at: p.updatedAt })),
  ].sort((a, b) => b.at.localeCompare(a.at)).slice(0, RECENT);
  const readiness = next && showReadiness(next.titles, passages);

  return (
    <div className="space-y-10">
      <PageHeader title="Workspace" actions={viewer ? <NewRiffButton userId={viewer.id} /> : <LinkButton href="/login?callbackUrl=/workspace" variant="primary">Sign in</LinkButton>}>
        {viewer ? "Private to you until you share it." : "Your riffs, songs, projects and setlists live here once you sign in."}
      </PageHeader>
      {next && (
        <section aria-label="Next show" className="ticket font-body">
          <DateBlock date={next.date} />
          <p className="mr-auto min-w-0"><span className="block text-sm font-semibold">{inDays(daysBetween(day, next.date))}{next.venue && `, ${next.venue}`}</span><Link href={`/gigs/${next.id}`} className="head hover:underline">{next.name}</Link>{readiness && <span className="block text-sm">{readiness}</span>}</p>
          <span className="flex flex-wrap gap-2"><LinkButton href={`/gigs/${next.id}`}>Edit setlist</LinkButton><LinkButton href={`/gigs/${next.id}/stage`} variant="primary">Open stage view</LinkButton></span>
        </section>
      )}
      {recent.length > 0 && (
        <section>
          <SectionHead title="Recent" />
          <ul className="rows border-y border-line">
            {recent.map((r) => (
              <li key={r.href}>
                <Link href={r.href} className="grid min-h-14 grid-cols-[36px_minmax(0,1fr)_auto] items-center gap-x-3.5 py-2 font-body hover:bg-surface sm:grid-cols-[36px_minmax(0,1.4fr)_minmax(0,1fr)_100px_60px]">
                  <Mark paint={PAINT[r.kind]} icon={r.icon} />
                  <span className="name truncate">{r.name}</span>
                  <span className="hidden truncate text-sm tabular-nums text-muted sm:block">{r.facts.filter(Boolean).join(", ")}</span>
                  <span className="hidden text-sm text-muted sm:block">{r.kind}</span>
                  <TimeAgo iso={r.at} className="text-right text-sm tabular-nums text-muted" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section>
        <SectionHead title="Tools" />
        <ul className="slabs mt-3 [--slab:12.5rem]">
          {TOOLS.map((t) => (
            <li key={t.href}>
              <Link href={t.href} className="slab h-full font-body" style={painted(PAINT[t.kind])}>
                <Icon name={t.icon} size={30} />
                <span className="head">{t.name}</span>
                <span className="mt-1 text-sm leading-snug">{t.what}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
