import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { optionalActor } from "@/lib/api";
import { diffTones } from "@/lib/tone-compare";
import { getTone, savedTones, type ToneView } from "@/lib/tones";
import { Button, EmptyState, PageHeader, Provenance } from "@/components/app/ui";
import { tankGDiff } from "@/lib/devices/tank-g";
import TankGDiff from "@/components/tone/TankGDiff";

export const metadata: Metadata = { title: "Compare tones", robots: { index: false } };

const idFrom = (v?: string) => v?.trim().match(/([a-z0-9]{20,32})\/?$/i)?.[1] ?? v?.trim();

function Picker({ a, b, choices }: { a?: string; b?: string; choices: { id: string; name: string }[] }) {
  return (
    <form action="/compare" className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
      {(["a", "b"] as const).map((k) => (
        <label key={k} className="block">
          <span className="label-engraved">Tone {k.toUpperCase()}</span>
          <input name={k} defaultValue={k === "a" ? a : b} list="tone-choices" placeholder="Paste a tone link or pick one" autoComplete="off" className="panel-inset mt-2 h-11 w-full rounded-md px-3 font-body text-base sm:text-sm" />
        </label>
      ))}
      <datalist id="tone-choices">{choices.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</datalist>
      <Button type="submit" variant="primary" className="h-11 self-end">Compare</Button>
    </form>
  );
}

function Delta({ d }: { d: number | null }) {
  if (d === null || d === 0) return <span className="text-muted">{d === 0 ? "=" : "—"}</span>;
  return <span className="font-semibold">{d > 0 ? "+" : ""}{d}</span>;
}

function Header({ t, label }: { t: ToneView; label: string }) {
  return (
    <div className="min-w-0">
      <p className="label-engraved">{label}</p>
      <Link href={`/t/${t.id}`} className="line-clamp-2 block font-display text-lg font-semibold leading-tight hover:underline">{t.name}</Link>
      <p className="font-body text-[13px] text-muted">{t.anonymous ? t.author.name : `@${t.author.handle}`}{t.origin === "generated" && ", Resoniq-generated"}</p>
    </div>
  );
}

export default async function ComparePage({ searchParams }: { searchParams: Promise<{ a?: string; b?: string; changes?: string }> }) {
  const sp = await searchParams;
  const viewer = await optionalActor();
  const [a, b] = await Promise.all([idFrom(sp.a), idFrom(sp.b)].map((id) => (id ? getTone(id, viewer?.id ?? null) : null)));
  const choices = viewer
    ? [
        ...(await prisma.tone.findMany({ where: { userId: viewer.id }, select: { id: true, name: true }, take: 50, orderBy: { createdAt: "desc" } })),
        ...(await savedTones(viewer.id, null, 50)).items.map((t) => ({ id: t.id, name: t.name })),
      ]
    : [];
  const d = a && b ? diffTones(a, b) : null;
  // Both on the TANK-G: compare the panel itself, control by control.
  const panel = a?.declared && b?.declared ? tankGDiff(a.declared, b.declared) : null;
  const changesOnly = sp.changes === "1";
  const toggleHref = `/compare?${new URLSearchParams({ a: sp.a ?? "", b: sp.b ?? "", ...(!changesOnly && { changes: "1" }) })}`;

  return (
    <div className="space-y-6">
      <PageHeader title="Compare tones">What differs, knob by knob. Declared settings are compared only with declared ones, and estimates with estimates.</PageHeader>
      <Picker a={sp.a} b={sp.b} choices={choices} />
      {!d ? (
        <EmptyState icon="compare" title="Pick two tones">Open any tone and press Compare, or paste two tone links above.</EmptyState>
      ) : (
        <div className="space-y-10">
          <div className="grid grid-cols-2 gap-6 border-t border-line pt-4"><Header t={a!} label="A" /><Header t={b!} label="B" /></div>
          {panel && <TankGDiff rows={panel} changesOnly={changesOnly} toggleHref={toggleHref} />}
          {d.instrument.a || d.instrument.b ? (
            <div className="grid grid-cols-2 gap-6 border-t border-line pt-4 font-body text-[15px]"><span>{d.instrument.a ?? "—"}</span><span>{d.instrument.b ?? "—"}</span></div>
          ) : null}
          {[["Declared amp settings", d.declaredAmp, "declared"], ["Inferred amp settings (0–100)", d.inferredAmp, "inferred"]].map(([title, rows, kind]) =>
            (rows as typeof d.declaredAmp).length ? (
              <section key={title as string}>
                <div className="flex items-center justify-between border-b border-line pb-3"><h2 className="font-display text-lg font-semibold">{title as string}</h2><Provenance kind={kind as "declared" | "inferred"} /></div>
                <table className="w-full font-body text-sm tabular-nums">
                  <thead><tr className="text-left text-muted"><th className="pr-4 py-2 font-normal">Control</th><th className="pr-4 py-2 font-normal">A</th><th className="pr-4 py-2 font-normal">B</th><th className="pr-4 py-2 font-normal">Difference</th></tr></thead>
                  <tbody>
                    {(rows as typeof d.declaredAmp).map((r) => (
                      <tr key={r.control} className="border-t border-line"><td className="pr-4 py-2 text-ink-dim">{r.control}</td><td className="pr-4 py-2">{r.a ?? "—"}</td><td className="pr-4 py-2">{r.b ?? "—"}</td><td className="pr-4 py-2"><Delta d={r.delta} /></td></tr>
                    ))}
                  </tbody>
                </table>
              </section>
            ) : null,
          )}
          {d.chain.length > 0 && (
            <section>
              <div className="flex items-center justify-between border-b border-line pb-3"><h2 className="font-display text-lg font-semibold">Signal chain</h2><Provenance kind="declared" /></div>
              <ol>
                {d.chain.map((r) => (
                  <li key={r.position} className={`grid grid-cols-[2.5rem_1fr_1fr] gap-3 border-t border-line pr-4 py-2.5 font-body text-sm first:border-t-0 ${r.same ? "text-muted" : ""}`}>
                    <span className="tabular-nums text-muted">{r.position}</span>
                    {[r.a, r.b].map((blk, i) => <span key={i} className={blk ? "" : "text-muted"}>{blk ? `${blk.ref?.model ?? blk.category}${blk.enabled ? "" : " (off)"}` : "—"}</span>)}
                  </li>
                ))}
              </ol>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
