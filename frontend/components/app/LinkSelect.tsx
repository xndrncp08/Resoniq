"use client";

import { useRouter } from "next/navigation";
import type { TabItem } from "@/components/app/ui";

/** The same items as Tabs, folded into one menu: for sorting and filters that shouldn't compete with the content. */
export default function LinkSelect({ label, items }: { label: string; items: TabItem[] }) {
  const router = useRouter();
  const current = items.find((i) => i.active)?.href ?? items[0]?.href;
  return (
    <label className="inline-flex h-11 items-center gap-1.5 font-body text-sm text-muted">
      {label}
      <select value={current} onChange={(e) => router.push(e.target.value, { scroll: false })} className="h-8 max-w-[11rem] cursor-pointer rounded-md bg-transparent pr-1 font-medium text-ink hover:bg-surface-2">
        {items.map((i) => <option key={i.href} value={i.href}>{i.label}</option>)}
      </select>
    </label>
  );
}
