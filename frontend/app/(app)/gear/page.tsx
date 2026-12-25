import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { GEAR_KINDS, GEAR_SELECT, popularGear } from "@/lib/gear";
import { KIND_ICON, KIND_LABEL, KIND_PAINT } from "@/components/tone/gear-icons";
import { Mark, PageHeader, Tabs, Toolbar } from "@/components/app/ui";

export const metadata: Metadata = { title: "Gear", description: "The guitars, basses, amps, pedals, modelers and plugins in musicians' shared tones." };


export default async function GearPage({ searchParams }: { searchParams: Promise<{ kind?: string; q?: string }> }) {
  const sp = await searchParams;
  const kind = GEAR_KINDS.find((k) => k === sp.kind) ?? null;
  const q = sp.q?.trim().slice(0, 80);
  const [items, popular] = await Promise.all([
    prisma.gearItem.findMany({
      where: { status: "APPROVED", ...(kind && { kind }), ...(q && { OR: [{ brand: { contains: q, mode: "insensitive" } }, { model: { contains: q, mode: "insensitive" } }] }) },
      orderBy: [{ brand: "asc" }, { model: "asc" }],
      take: 300,
      select: GEAR_SELECT,
    }),
    popularGear(kind, 8),
  ]);
  return (
    <div>
      <PageHeader title="Gear">The amps, pedals, guitars and modelers in shared tones. Missing something? Add it as custom gear in a rig.</PageHeader>
      <Toolbar>
        <Tabs label="Gear type" className="min-w-0" items={[{ href: "/gear", label: "All", active: !kind }, ...GEAR_KINDS.map((k) => ({ href: `/gear?kind=${k}`, label: KIND_LABEL[k], active: kind === k }))]} />
        <form action="/gear" role="search" className="relative w-full pb-2 sm:w-64 sm:pb-0">
          {kind && <input type="hidden" name="kind" value={kind} />}
          <label className="sr-only" htmlFor="gq">Search gear</label>
          <input id="gq" name="q" defaultValue={q} placeholder="Search brands and models" className="panel-inset h-9 w-full rounded-md px-3 font-body text-sm" />
        </form>
      </Toolbar>
      <div className="mt-8 grid gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,1fr)_300px]">
        <ul className="content-start gap-x-10 sm:grid sm:grid-cols-2 lg:order-1">
          {items.map((g) => (
            <li key={g.id} className="border-b border-line">
              <Link href={`/gear/${g.slug}`} className="flex items-center gap-3 py-2 font-body text-[15px] hover:bg-surface">
                <Mark paint={KIND_PAINT[g.kind]} icon={KIND_ICON[g.kind]} />
                <span className="min-w-0 truncate"><span className="text-muted">{g.brand}</span> <span className="font-semibold">{g.model}</span></span>
              </Link>
            </li>
          ))}
          {!items.length && <li className="py-3 font-body text-[15px] text-muted">No gear matches.</li>}
        </ul>
        {popular.length > 0 && (
          <section className="lg:order-2">
            <h2 className="mb-3 head">Most used in public tones</h2>
            <ol className="rows border-y border-line">
              {popular.map((g) => (
                <li key={g.id}><Link href={`/gear/${g.slug}`} className="flex items-center gap-3 py-2 font-body text-[15px] hover:bg-surface"><Mark paint={KIND_PAINT[g.kind]} icon={KIND_ICON[g.kind]} /><span className="min-w-0 flex-1 truncate">{g.brand} <span className="font-semibold">{g.model}</span></span><span className="shrink-0 text-[13px] tabular-nums text-muted">{g.uses} tones</span></Link></li>
              ))}
            </ol>
          </section>
        )}
      </div>
    </div>
  );
}
