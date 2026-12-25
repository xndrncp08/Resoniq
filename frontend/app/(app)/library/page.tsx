import type { Metadata } from "next";
import { loadLibrary } from "@/lib/library";
import ToneLibraryClient from "@/components/library/ToneLibraryClient";
import { requirePageUserId } from "@/lib/session";
import { PageHeader } from "@/components/app/ui";

export const metadata: Metadata = { title: "Your tones" };

export default async function LibraryPage() {
  const userId = await requirePageUserId("/library");

  const recipes = await loadLibrary(userId);

  return (
    <div>
      <PageHeader title="Your tones">Everything you&apos;ve made or saved.</PageHeader>
      <ToneLibraryClient initialTones={recipes} />
    </div>
  );
}
