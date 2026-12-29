"use client";

import { useQuery } from "@tanstack/react-query";
import { presetsQuery, savedTonesQuery } from "@/lib/queries/studio";

/** Links something to one of your tones or one you've saved. `name`: what's linked now, in case it's neither. */
export default function TonePicker({ userId, value, name, onChange, className }: { userId: string; value: string; name?: string | null; onChange: (toneId: string) => void; className: string }) {
  const mine = useQuery(presetsQuery(userId)).data ?? [];
  const saved = (useQuery(savedTonesQuery(userId)).data ?? []).filter((t) => !mine.some((m) => m.id === t.id));
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} className={className}>
      <option value="">No tone</option>
      {value && ![...mine, ...saved].some((t) => t.id === value) && <option value={value}>{name ?? "A tone that's no longer available"}</option>}
      {mine.length > 0 && <optgroup label="Your tones">{mine.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</optgroup>}
      {saved.length > 0 && <optgroup label="Saved">{saved.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</optgroup>}
    </select>
  );
}
