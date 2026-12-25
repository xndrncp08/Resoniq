import type { Metadata } from "next";
import CanvasList from "@/components/canvas/CanvasList";
import { listCanvases } from "@/lib/canvas/service";
import { requirePageUserId } from "@/lib/session";

export const metadata: Metadata = { title: "Songwriting", robots: { index: false } };

export default async function WritePage() {
  const userId = await requirePageUserId("/write");
  return <CanvasList userId={userId} initial={await listCanvases(userId)} />;
}
