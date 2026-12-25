import type { Metadata } from "next";
import { LinkButton, PageHeader } from "@/components/app/ui";
import Metronome from "@/components/practice/Metronome";
import LoopPlayer from "@/components/practice/LoopPlayer";
import PracticeNote from "@/components/practice/PracticeNote";
import TempoLadder from "@/components/practice/TempoLadder";
import { optionalActor } from "@/lib/api";
import { getTone } from "@/lib/tones";
import { Provenance } from "@/components/app/ui";

type Props = { searchParams: Promise<{ tone?: string | string[] }> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const { tone } = await searchParams;
  return {
    title: "Practice room",
    description: "A free practice room for any musician. Tap a tempo, loop a recording, slow down a phrase and keep a practice note. No account needed.",
    // A tone can be unlisted; keep its practice context out of search results too.
    ...(tone && { robots: { index: false, follow: false } }),
  };
}

export default async function PracticePage({ searchParams }: Props) {
  const { tone: rawId } = await searchParams;
  const id = typeof rawId === "string" && rawId.length <= 100 ? rawId : undefined;
  const viewer = id ? await optionalActor() : null;
  const tone = id ? await getTone(id, viewer?.id ?? null) : null;
  return (
    <div className="space-y-12">
      <PageHeader title="Practice" actions={<LinkButton href="/tones">Find a sound to try</LinkButton>}>
        A metronome, a looper for the hard part, and a tempo ladder. Works with any instrument.
      </PageHeader>
      {tone && (
        <aside aria-label="Your sound for this session" className="-mt-6 flex flex-wrap items-center gap-x-6 gap-y-3 border-y border-line py-4 font-body">
          <div className="mr-auto"><p className="font-semibold">{tone.name}</p><Provenance kind={tone.origin === "generated" ? "generated" : tone.declared ? "declared" : "inferred"} /></div>
          <div className="flex gap-2"><LinkButton href={`/t/${tone.id}`}>Tone settings</LinkButton><LinkButton href={`/studio?tone=${tone.id}`} icon="amp">Open in Studio</LinkButton></div>
        </aside>
      )}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]"><Metronome /><LoopPlayer /></div>
      <TempoLadder />
      <PracticeNote />
    </div>
  );
}
