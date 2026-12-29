import type { Metadata } from "next";
import { loadLibrary } from "@/lib/library";
import ToneLibraryClient from "@/components/library/ToneLibraryClient";
import { requirePageUserId } from "@/lib/session";
import { EmptyState, LinkButton, PageHeader, Tabs } from "@/components/app/ui";
import ToneList from "@/components/tone/ToneList";
import { savedTones } from "@/lib/tones";

export const metadata: Metadata = { title: "Your tones" };

export default async function LibraryPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const userId = await requirePageUserId("/library");
  const saved = (await searchParams).tab === "saved";

  return (
    <div>
      <PageHeader title="Your tones">Every sound you&apos;ve made or saved.</PageHeader>
      <Tabs label="Your tones" items={[{ href: "/library", label: "Made by you", active: !saved }, { href: "/library?tab=saved", label: "Saved", active: saved }]} />
      <div className="mt-5">{saved ? <Saved userId={userId} /> : <ToneLibraryClient initialTones={await loadLibrary(userId)} />}</div>
    </div>
  );
}

/** Other people's tones, kept. */
async function Saved({ userId }: { userId: string }) {
  const { items, nextCursor } = await savedTones(userId, null, 20);
  return <ToneList endpoint="/api/tones/saved?limit=20" initial={items} cursor={nextCursor} empty={<EmptyState icon="bookmark" title="Nothing saved yet" action={<LinkButton href="/tones" variant="primary">Find a sound</LinkButton>}>Save a tone and it waits here, in the Studio&apos;s preset list, and for your riffs and setlists.</EmptyState>} />;
}
