import Link from "next/link";
import type { tankGDiff } from "@/lib/devices/tank-g";

type Rows = NonNullable<ReturnType<typeof tankGDiff>>;

/** The TANK-G panel compared control by control, grouped like the pedal, with changes marked in text, not only colour. */
export default function TankGDiff({ rows, changesOnly, toggleHref }: { rows: Rows; changesOnly: boolean; toggleHref: string }) {
  const changed = rows.filter((r) => r.changed).length;
  const shown = changesOnly ? rows.filter((r) => r.changed) : rows;
  const sections = [...new Set(shown.map((r) => r.section))];
  return (
    <section aria-labelledby="tank-diff-h">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
        <div>
          <h2 id="tank-diff-h" className="font-display text-lg font-semibold">M-VAVE TANK-G panel</h2>
          <p className="font-body text-[13px] text-muted">{changed === 0 ? "Identical panel settings" : `${changed} of ${rows.length} controls differ`}</p>
        </div>
        {changed > 0 && <Link href={toggleHref} scroll={false} className="link font-body text-sm">{changesOnly ? "Show all controls" : "Show changes only"}</Link>}
      </div>
      <div role="region" aria-label="TANK-G panel comparison" tabIndex={0} className="overflow-x-auto">
        <table className="w-full min-w-[520px] font-body text-sm tabular-nums">
          <thead><tr className="text-left text-muted"><th scope="col" className="pr-4 py-2 font-normal">Control</th><th scope="col" className="pr-4 py-2 font-normal">A</th><th scope="col" className="pr-4 py-2 font-normal">B</th><th scope="col" className="pr-4 py-2 font-normal">Difference</th></tr></thead>
          {sections.map((s) => (
            <tbody key={s}>
              <tr className="border-t border-line"><th scope="rowgroup" colSpan={4} className="pr-4 pb-2 pt-5 text-left font-semibold">{s}</th></tr>
              {shown.filter((r) => r.section === s).map((r) => (
                <tr key={r.control} className={`border-t border-line ${r.changed ? "" : "text-muted"}`}>
                  <th scope="row" className="pr-4 py-2 text-left font-normal text-ink-dim">
                    {r.changed && <span aria-hidden className="mr-2 inline-block h-1.5 w-1.5 rounded-full bg-ink align-middle" />}
                    {r.control}{r.changed && <span className="sr-only"> (changed)</span>}
                  </th>
                  <td className="pr-4 py-2">{r.a}</td>
                  <td className={`pr-4 py-2 ${r.changed ? "font-semibold" : ""}`}>{r.b}</td>
                  <td className="pr-4 py-2 tabular-nums">{r.delta === null ? (r.changed ? <span className="text-muted">changed</span> : "=") : `${r.delta > 0 ? "+" : ""}${r.delta}`}</td>
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </div>
    </section>
  );
}
