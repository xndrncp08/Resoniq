import type { Metadata } from "next";
import { LinkButton, PageHeader } from "@/components/app/ui";
import PracticeNote from "@/components/practice/PracticeNote";
import PracticeRoom from "@/components/practice/PracticeRoom";
import { optionalActor } from "@/lib/api";
import { MAX_BPM, MIN_BPM } from "@/lib/practice";
import { getRiff } from "@/lib/riffs/service";
import { getTone } from "@/lib/tones";
import { Provenance } from "@/components/app/ui";

/** ?tone= a sound for the session, ?passage= one to put on the metronome, ?riff= a riff to practise along with, ?work=&bpm= a song or part to start working up. */
type Props = { searchParams: Promise<Partial<Record<"tone" | "passage" | "riff" | "work" | "bpm", string | string[]>>> };
const one = (v: string | string[] | undefined, max = 100) => (typeof v === "string" && v.length <= max && v.trim() ? v.trim() : undefined);

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const personal = Object.keys(await searchParams).length > 0;
  return {
    title: "Practice room",
    description: "A free practice room for any musician. Tap a tempo, loop a recording, slow down a phrase and keep a practice note. No account needed.",
    // A tone can be unlisted, and the rest is someone's own practice: only the plain page belongs in search results.
    ...(personal && { robots: { index: false, follow: false } }),
  };
}

export default async function PracticePage({ searchParams }: Props) {
  const sp = await searchParams;
  const [id, riffId, passageId, title] = [one(sp.tone), one(sp.riff), one(sp.passage), one(sp.work, 120)];
  const viewer = id || riffId ? await optionalActor() : null;
  const [tone, riff] = await Promise.all([id ? getTone(id, viewer?.id ?? null) : null, riffId && viewer ? getRiff(viewer.id, riffId) : null]);
  const bpm = Number(one(sp.bpm));
  const work = riff ? { title: riff.title, bpm: riff.bpm } : title ? { title, bpm: Number.isInteger(bpm) && bpm >= MIN_BPM && bpm <= MAX_BPM ? bpm : null } : undefined;
  return (
    <div className="space-y-12">
      <PageHeader title="Practice" actions={<LinkButton href="/tones">Find a sound to try</LinkButton>}>
        A metronome, a looper for the hard part, and a way to work passages up to speed. Any instrument.
      </PageHeader>
      {tone && (
        <aside aria-label="Your sound for this session" className="-mt-6 flex flex-wrap items-center gap-x-6 gap-y-3 border-y border-line py-4 font-body">
          <div className="mr-auto"><p className="font-semibold">{tone.name}</p><Provenance kind={tone.origin === "generated" ? "generated" : tone.declared ? "declared" : "inferred"} /></div>
          <div className="flex gap-2"><LinkButton href={`/t/${tone.id}`}>Tone settings</LinkButton><LinkButton href={`/studio?tone=${tone.id}`} icon="amp">Open in Studio</LinkButton></div>
        </aside>
      )}
      <PracticeRoom passageId={passageId} work={work} riff={riff && { title: riff.title, bpm: riff.bpm, takes: riff.allTakes.map(({ id, label, src }) => ({ id, label, src })) }} />
      <PracticeNote />
    </div>
  );
}
