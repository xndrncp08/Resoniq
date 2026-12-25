import type { Metadata } from "next";
import RiffList from "@/components/riffs/RiffList";
import { listRiffs } from "@/lib/riffs/service";
import { requirePageUserId } from "@/lib/session";

export const metadata: Metadata = { title: "Riffs", robots: { index: false } };

export default async function RiffsPage() {
  const userId = await requirePageUserId("/riffs");
  return (
    <RiffList userId={userId} initial={await listRiffs(userId)} />
  );
}
