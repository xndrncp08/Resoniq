import type { Metadata } from "next";
import { loadLibrary } from "@/lib/library";
import ToneLibraryClient from "@/components/library/ToneLibraryClient";
import { requirePageUserId } from "@/lib/session";
import { PageHeader } from "@/components/app/ui";

export const metadata: Metadata = { title: "Your tones" };

export default async function LibraryPage() {
  const userId = await requirePageUserId("/library");

  const tones = await loadLibrary(userId);

  return (
    <div>
      <PageHeader title="Your tones">Every sound you&apos;ve made, from the Studio, a song or your own rig.</PageHeader>
      <ToneLibraryClient initialTones={tones} />
    </div>
  );
}
