import type { ReactNode } from "react";

/** Dense data table for the console: sticky header, hairline rows, horizontal scroll on small screens. */
export default function Table({ head, children, empty }: { head: string[]; children: ReactNode; empty?: string }) {
  return (
    <div className="panel overflow-x-auto" tabIndex={0} role="region" aria-label={`Table: ${head.filter(Boolean).join(", ")}`}>
      <table className="w-full min-w-[640px] text-left font-body text-sm">
        <thead className="sticky top-0 bg-surface">
          <tr>{head.map((h) => <th key={h} scope="col" className="label-engraved border-b border-line px-4 py-2.5 font-normal">{h || <span className="sr-only">Actions</span>}</th>)}</tr>
        </thead>
        <tbody className="[&>tr]:border-b [&>tr]:border-line [&>tr:last-child]:border-0 [&_td]:px-4 [&_td]:py-2.5 [&_td]:align-middle">{children}</tbody>
      </table>
      {empty && <p className="px-4 py-6 text-center font-body text-sm text-muted">{empty}</p>}
    </div>
  );
}

const ATTENTION: Record<string, string> = { SUSPENDED: "text-amber", HELD: "text-amber", PENDING: "text-amber", OPEN: "text-amber", BANNED: "text-danger", REMOVED: "text-danger", FAILED: "text-danger", REJECTED: "text-danger" };

/** A status in words. Only the ones that need someone get a colour. */
export function Status({ status }: { status: string }) {
  return <span className={`font-body text-sm ${ATTENTION[status] ?? "text-ink-dim"}`}>{status.toLowerCase()}</span>;
}
