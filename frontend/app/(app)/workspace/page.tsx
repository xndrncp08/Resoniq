import type { Metadata } from "next";
import Link from "next/link";
import { optionalActor } from "@/lib/api";
import { listRiffs } from "@/lib/riffs/service";
import { listCanvases } from "@/lib/canvas/service";
import { listProjects, STAGE_LABEL } from "@/lib/projects";
import { listSetlists } from "@/lib/setlists";
import NewRiffButton from "@/components/riffs/NewRiffButton";
import Icon, { type IconName } from "@/components/icons/Icon";
import { LinkButton, PageHeader, SectionHead, TimeAgo } from "@/components/app/ui";

export const metadata: Metadata = { title: "Workspace" };

const TOOLS: { href: string; name: string; icon: IconName; what: string }[] = [
  { href: "/riffs", name: "Riffs", icon: "mic", what: "Record an idea and keep every take." },
  { href: "/write", name: "Songs", icon: "edit", what: "Lyrics, chords, sections and arrangement." },
  { href: "/projects", name: "Projects", icon: "users", what: "Work on a song with other musicians." },
  { href: "/gigs", name: "Setlists", icon: "sort", what: "Plan the show, then run it from the stage view." },
  { href: "/practice", name: "Practice", icon: "clock", what: "Metronome, looper and tempo ladder. No account needed." },
];

/** What you were working on, whichever tool it's in, newest first. */
export default async function WorkspacePage() {
  const viewer = await optionalActor();
  const [riffs, songs, projects, setlists] = viewer ? await Promise.all([listRiffs(viewer.id), listCanvases(viewer.id), listProjects(viewer.id), listSetlists(viewer.id)]) : [[], [], [], []];
  const recent = [
    ...riffs.map((r) => ({ href: `/riffs/${r.id}`, name: r.title, kind: "Riff", icon: "mic" as const, facts: [r.key, r.bpm && `${r.bpm} BPM`, `${r.takes} ${r.takes === 1 ? "take" : "takes"}`], at: r.updatedAt })),
    ...songs.map((s) => ({ href: `/write/${s.id}`, name: s.title, kind: "Song", icon: "edit" as const, facts: [s.key, `${s.sections} ${s.sections === 1 ? "section" : "sections"}`], at: s.updatedAt })),
    ...projects.map((p) => ({ href: `/messages/${p.id}`, name: p.title ?? "Untitled project", kind: "Project", icon: "users" as const, facts: [STAGE_LABEL[p.stage]], at: p.lastActivity })),
    ...setlists.map((s) => ({ href: `/gigs/${s.id}`, name: s.name, kind: "Setlist", icon: "sort" as const, facts: [`${s.songs} ${s.songs === 1 ? "song" : "songs"}`, s.venue], at: s.updatedAt })),
  ].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 12);
  const today = new Date().toISOString().slice(0, 10);
  const next = setlists.filter((s) => s.date && s.date.slice(0, 10) >= today).sort((a, b) => a.date!.localeCompare(b.date!))[0];

  return (
    <div className="space-y-10">
      <PageHeader title="Workspace" actions={viewer ? <NewRiffButton userId={viewer.id} /> : <LinkButton href="/login?callbackUrl=/workspace" variant="primary">Sign in</LinkButton>}>
        {viewer ? "Private to you until you share it." : "Your riffs, songs, projects and setlists live here once you sign in."}
      </PageHeader>
      {next && (
        <section aria-label="Next show" className="panel flex flex-wrap items-center gap-x-2 gap-y-3 p-5">
          <p className="mr-auto font-body max-sm:basis-full"><span className="block text-sm text-muted">Next show, {new Date(next.date!).toLocaleDateString("en", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" })}{next.venue && `, ${next.venue}`}</span><Link href={`/gigs/${next.id}`} className="font-display text-lg font-semibold">{next.name}</Link></p>
          <LinkButton href={`/gigs/${next.id}`}>Edit setlist</LinkButton>
          <LinkButton href={`/gigs/${next.id}/stage`} variant="primary">Open stage view</LinkButton>
        </section>
      )}
      {recent.length > 0 && (
        <section>
          <SectionHead title="Recent" />
          <ul className="rows border-y border-line">
            {recent.map((r) => (
              <li key={r.href}>
                <Link href={r.href} className="grid min-h-14 grid-cols-[24px_minmax(0,1fr)_auto] items-center gap-x-3 py-2 font-body hover:bg-surface sm:grid-cols-[24px_minmax(0,1.4fr)_minmax(0,1fr)_100px_60px]">
                  <Icon name={r.icon} size={18} className="text-muted" />
                  <span className="truncate text-[15px] font-medium">{r.name}</span>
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
        <ul className="grid gap-x-10 sm:grid-cols-2">
          {TOOLS.map((t) => (
            <li key={t.href} className="border-t border-line">
              <Link href={t.href} className="flex min-h-16 items-center gap-4 py-3 hover:bg-surface">
                <Icon name={t.icon} size={20} className="shrink-0 text-muted" />
                <span className="font-body"><span className="block text-[15px] font-semibold">{t.name}</span><span className="block text-sm text-muted">{t.what}</span></span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
