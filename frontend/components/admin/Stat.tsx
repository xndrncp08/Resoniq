import Link from "next/link";

/** One number with its label and optional context. Coloured only when something needs attention. */
export default function Stat({ label, value, sub, href, alert = false }: { label: string; value: string | number; sub?: string; href?: string; alert?: boolean }) {
  const body = (
    <>
      <span className="label-engraved">{label}</span>
      <span className={`mt-1 block font-display text-3xl font-semibold tabular-nums ${alert ? "text-amber" : ""}`}>{typeof value === "number" ? value.toLocaleString() : value}</span>
      {sub && <span className="mt-0.5 block text-[13px] text-muted">{sub}</span>}
    </>
  );
  const cls = "block border-t border-line pt-3 font-body";
  return href ? <Link href={href} className={`${cls} hover:border-ink`}>{body}</Link> : <div className={cls}>{body}</div>;
}
