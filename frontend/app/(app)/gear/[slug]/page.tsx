import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { optionalActor } from "@/lib/api";
import { GEAR_SELECT } from "@/lib/gear";
import { listTones } from "@/lib/tones";
import { EmptyState, LinkButton, PageHeader } from "@/components/app/ui";
import ToneList from "@/components/tone/ToneList";
import { KIND_LABEL } from "@/components/tone/gear-icons";
import TankGLibrary from "@/components/tone/TankGLibrary";
import { TANK_G_SLUG } from "@/lib/devices/tank-g";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | undefined>> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const g = await prisma.gearItem.findFirst({ where: { slug: (await params).slug, status: "APPROVED" }, select: { brand: true, model: true } });
  if (!g) return { title: "Gear not found" };
  if ((await params).slug === TANK_G_SLUG) return { title: "M-VAVE TANK-G presets and settings", description: "Browse M-VAVE TANK-G presets by genre, amp slot and effect, with knob-by-knob setup sheets and the pedal's verified capabilities." };
  return { title: `${g.brand} ${g.model}`, description: `Tones shared on Resoniq using the ${g.brand} ${g.model}.` };
}

export default async function GearItemPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const item = await prisma.gearItem.findFirst({ where: { slug, status: "APPROVED" }, select: GEAR_SELECT });
  if (!item) notFound();
  const viewer = await optionalActor();
  const device = slug === TANK_G_SLUG;
  const tones = device ? null : await listTones(viewer?.id ?? null, { sort: "popular", gearId: item.id, cursor: null, limit: 18 });
  return (
    <div className="space-y-8">
      <PageHeader title={`${item.brand} ${item.model}`}>
        <Link href={`/gear?kind=${item.kind}`} className="link">{KIND_LABEL[item.kind]}</Link>{item.controls.length > 0 && `. Controls: ${item.controls.join(", ")}`}
      </PageHeader>
      {tones ? (
        <section>
          <h2 className="mb-3 border-b border-line pb-3 font-display text-lg font-semibold">Public tones using it</h2>
          <ToneList endpoint={`/api/tones/public?sort=popular&gear=${item.id}&limit=18`} initial={tones.items} cursor={tones.nextCursor} empty={<EmptyState icon="tone" title="No public tones yet" action={<LinkButton href="/tones/new" variant="primary">Share a rig with it</LinkButton>} />} />
        </section>
      ) : (
        <TankGLibrary gearId={item.id} slug={slug} sp={await searchParams} viewerId={viewer?.id ?? null} />
      )}
    </div>
  );
}
