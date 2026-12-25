import type { Metadata } from "next";
import { BackLink } from "@/components/app/ui";
import { notFound } from "next/navigation";
import SetlistEditor from "@/components/gigs/SetlistEditor";
import { getSetlist } from "@/lib/setlists";
import { requirePageUserId } from "@/lib/session";

type Props = { params: Promise<{ id: string }> };

export const metadata: Metadata = { title: "Setlist", robots: { index: false } };

export default async function SetlistPage({ params }: Props) {
  const { id } = await params;
  const userId = await requirePageUserId(`/gigs/${id}`);
  const setlist = await getSetlist(userId, id);
  if (!setlist) notFound();
  return (
    <div className="max-w-4xl">
      <BackLink href="/gigs">Setlists</BackLink>
      <SetlistEditor key={setlist.id} userId={userId} initial={setlist} />
    </div>
  );
}
