import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requirePageUserId } from "@/lib/session";
import { PageHeader } from "@/components/app/ui";
import AnalysisRunner from "@/components/tone/AnalysisRunner";
import type { EngineAnalysis } from "@/types/engine";
import { recoverAnalysisStatus } from "@/lib/analysis-status";

export const metadata: Metadata = { title: "Tone profile" };

export default async function SongStatusPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const userId = await requirePageUserId(`/analyze/${id}`);

  const stored = await prisma.song.findFirst({ where: { id, userId } });
  if (!stored) notFound();
  const song = recoverAnalysisStatus(stored);

  return (
    <>
      <PageHeader title={song.title ?? "Untitled upload"}>{song.artist ? `By ${song.artist}. Settings` : "Settings"} estimated from the recording, to start from and tune by ear.</PageHeader>
      <AnalysisRunner
        song={{
          id: song.id,
          title: song.title,
          artist: song.artist,
          createdAt: song.createdAt.toISOString(),
        }}
        initialStatus={song.status}
        initialError={song.analysisError}
        // Prisma's Json type is opaque; this is the python-engine response stored verbatim.
        initialData={song.analysisData as EngineAnalysis | null}
      />
    </>
  );
}
