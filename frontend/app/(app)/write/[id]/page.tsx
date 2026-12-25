import type { Metadata } from "next";
import { BackLink } from "@/components/app/ui";
import { notFound } from "next/navigation";
import CanvasEditor from "@/components/canvas/CanvasEditor";
import { getCanvas } from "@/lib/canvas/service";
import { requirePageUserId } from "@/lib/session";

type Props = { params: Promise<{ id: string }> };

export const metadata: Metadata = { title: "Song", robots: { index: false } };

export default async function CanvasPage({ params }: Props) {
  const { id } = await params;
  const userId = await requirePageUserId(`/write/${id}`);
  const canvas = await getCanvas(userId, id);
  if (!canvas) notFound();
  return (
    <div className="max-w-4xl">
      <BackLink href="/write">Songs</BackLink>
      <CanvasEditor key={canvas.id} userId={userId} initial={canvas} />
    </div>
  );
}
