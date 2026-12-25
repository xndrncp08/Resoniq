/** A read-only knob: a 0–10 value drawn as a pointer position, anything else (a name, ms, Hz) as text. */
export default function Dial({ label, value, sweep = 270 }: { label: string; value: number | string; sweep?: number }) {
  const n = typeof value === "number" && value >= 0 && value <= 10 ? value : null;
  return (
    <span className="flex w-16 flex-col items-center gap-1 text-center font-body">
      <span className="flex h-9 items-center">
        {n === null ? (
          <span className="max-w-16 truncate text-sm font-semibold tabular-nums" title={String(value)}>{value}</span>
        ) : (
          <svg viewBox="0 0 36 36" className="h-9 w-9" aria-hidden>
            <circle cx="18" cy="18" r="15" className="fill-surface-3" />
            <line x1="18" y1="15" x2="18" y2="4" className="stroke-copper" strokeWidth="3" strokeLinecap="round" transform={`rotate(${-sweep / 2 + (n / 10) * sweep} 18 18)`} />
          </svg>
        )}
      </span>
      <span className="legend max-w-full truncate" title={label}>{label}</span>
      {n !== null && <span className="text-[13px] tabular-nums text-muted">{n}</span>}
    </span>
  );
}
