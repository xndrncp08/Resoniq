import type { Metadata } from "next";
import { BackLink } from "@/components/app/ui";
import { notFound } from "next/navigation";
import RiffEditor from "@/components/riffs/RiffEditor";
import { getRiff } from "@/lib/riffs/service";
import { requirePageUserId } from "@/lib/session";

type Props = { params: Promise<{ id: string }> };

export const metadata: Metadata = { title: "Riff", robots: { index: false } };

export default async function RiffPage({ params }: Props) {
  const { id } = await params;
  const userId = await requirePageUserId(`/riffs/${id}`);
  const riff = await getRiff(userId, id);
  if (!riff) notFound();
  return (
    <div>
      <BackLink href="/riffs">Riffs</BackLink>
      <RiffEditor key={riff.id} userId={userId} initial={riff} />
    </div>
  );
}
