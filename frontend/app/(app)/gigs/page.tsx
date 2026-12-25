import type { Metadata } from "next";
import { PageHeader } from "@/components/app/ui";
import GigList from "@/components/gigs/GigList";
import { listSetlists } from "@/lib/setlists";
import { requirePageUserId } from "@/lib/session";

export const metadata: Metadata = { title: "Gig Mode", robots: { index: false } };

export default async function GigsPage() {
  const userId = await requirePageUserId("/gigs");
  return (
    <div className="max-w-4xl">
      <PageHeader title="Setlists">Songs in order, with tempo, key, tone and notes. Gig Mode steps through them on stage by button, page-turner or MIDI footswitch.</PageHeader>
      <GigList userId={userId} initial={await listSetlists(userId)} />
    </div>
  );
}
