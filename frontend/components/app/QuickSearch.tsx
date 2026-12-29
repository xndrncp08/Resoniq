"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { PAGES } from "@/components/app/areas";
import Icon, { type IconName } from "@/components/icons/Icon";
import { Mark } from "@/components/app/ui";
import { paintFor } from "@/components/rig/worlds";
import { api } from "@/lib/client-api";
import type { Hit } from "@/lib/search";
import { WORK_PAINT } from "@/lib/work";

const LOOK: Record<Exclude<Hit["kind"], "Musician" | "Community">, { icon: IconName; paint: string }> = {
  Riff: { icon: "mic", paint: WORK_PAINT.Riff }, Song: { icon: "edit", paint: WORK_PAINT.Song }, Setlist: { icon: "sort", paint: WORK_PAINT.Setlist },
  Practice: { icon: "clock", paint: WORK_PAINT.Practice }, Tone: { icon: "amp", paint: "#0f5040" }, Gear: { icon: "pedal", paint: "#3b4557" },
};
type Row = { href: string; title: string; note: string; kind?: Hit["kind"] };

/**
 * A search box that offers places to go as you type: your own riffs, songs,
 * setlists and tones first, then everything public. Enter without choosing
 * one opens the full results (of one `type`, if given). `shortcut`: "/" or
 * Ctrl/Cmd+K comes here.
 */
export default function QuickSearch({ shortcut = false, className, start = "", type, placeholder = "Search", autoFocus }: { shortcut?: boolean; className: string; start?: string; type?: string; placeholder?: string; autoFocus?: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState(start);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(-1);
  useEffect(() => { const t = setTimeout(() => setQ(text.trim()), 160); return () => clearTimeout(t); }, [text]);
  // Arriving somewhere puts the search away.
  const [shownOn, setShownOn] = useState(pathname);
  if (shownOn !== pathname) { setShownOn(pathname); setOpen(false); setText(start); }

  useEffect(() => {
    if (!shortcut) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      const el = e.target as HTMLElement;
      const typing = el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName);
      if (!((e.key === "k" && (e.metaKey || e.ctrlKey)) || (e.key === "/" && !typing && !e.metaKey && !e.ctrlKey && !e.altKey)) || document.querySelector("dialog[open], [aria-modal=true]")) return;
      e.preventDefault();
      // On narrow screens the box isn't in the header: go to the search page.
      if (input.current?.offsetParent) input.current.select(); else router.push("/search");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [shortcut, router]);

  const typed = text.trim();
  const { data } = useQuery<Hit[]>({ queryKey: ["quick-search", q.toLowerCase()], queryFn: ({ signal }) => api<{ hits: Hit[] }>(`/api/search/quick?q=${encodeURIComponent(q)}`, { signal }).then((r) => r.hits), enabled: q.length >= 2, staleTime: 30_000, placeholderData: keepPreviousData, retry: false });
  const all = `/search?q=${encodeURIComponent(typed)}${type ? `&type=${type}` : ""}`;
  const rows: Row[] = !typed ? [] : [
    ...PAGES.filter((p) => p.title.toLowerCase().startsWith(typed.toLowerCase())).slice(0, 3).map((p) => ({ ...p, note: "Page" })),
    ...(typed.length >= 2 ? (data ?? []).map((h) => ({ ...h, note: h.note ?? h.kind })) : []),
    { href: all, title: `All results for “${typed}”`, note: "" },
  ];
  const shown = open && rows.length > 0;

  const go = (href: string) => { setOpen(false); input.current?.blur(); router.push(href); };
  function onKeyDown(e: KeyboardEvent) {
    if (e.key === "Escape") { if (shown) { e.preventDefault(); setOpen(false); } else input.current?.blur(); return; }
    if (!shown || (e.key !== "ArrowDown" && e.key !== "ArrowUp" && e.key !== "Enter")) return;
    if (e.key === "Enter") { if (at >= 0 && rows[at]) { e.preventDefault(); go(rows[at].href); } return; }
    e.preventDefault();
    const next = (at + (e.key === "ArrowDown" ? 1 : -1) + rows.length + (at < 0 && e.key === "ArrowUp" ? 1 : 0)) % rows.length;
    setAt(next);
    document.getElementById(`${id}-${next}`)?.scrollIntoView({ block: "nearest" });
  }

  return (
    <form action="/search" role="search" aria-label="All of Resoniq" className="relative font-body" onSubmit={(e) => { e.preventDefault(); if (typed) go(all); }} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
      <Icon name="search" size={16} className="pointer-events-none absolute left-3 top-1/2 z-[1] -translate-y-1/2 text-white/70" />
      <input
        ref={input} name="q" autoComplete="off" value={text} aria-label="Search Resoniq" placeholder={placeholder} autoFocus={autoFocus} maxLength={100} className={`w-full ${className}`}
        role="combobox" aria-expanded={shown} aria-controls={`${id}-list`} aria-autocomplete="list" aria-activedescendant={shown && at >= 0 ? `${id}-${at}` : undefined}
        onChange={(e) => { setText(e.target.value); setOpen(true); setAt(-1); }} onFocus={() => setOpen(text !== start)} onKeyDown={onKeyDown}
      />
      {shortcut && !text && <kbd aria-hidden className="pointer-events-none absolute right-2 top-1/2 grid size-5 -translate-y-1/2 place-items-center rounded border border-line-strong font-body text-xs text-muted">/</kbd>}
      {shown && (
        <ul id={`${id}-list`} role="listbox" aria-label="Go to" className="absolute right-0 top-[calc(100%+0.5rem)] z-50 text-ink max-h-[min(32rem,70dvh)] w-[min(26rem,calc(100vw-2rem))] overflow-y-auto rounded-lg bg-surface-2 p-1.5 shadow-panel">
          {rows.map((r, i) => (
            <li key={r.href} role="presentation">
              <Link href={r.href} role="option" id={`${id}-${i}`} aria-selected={i === at} tabIndex={-1} prefetch={false} onMouseDown={(e) => e.preventDefault()} onPointerMove={() => setAt(i)} onClick={() => setOpen(false)} className={`flex min-h-11 items-center gap-3 rounded-md px-2 py-1.5 ${i === at ? "bg-surface-3" : ""}`}>
                {r.kind === "Musician" || r.kind === "Community" ? <Mark paint={paintFor(r.href.split("/").pop()!)} letter={r.title} size={30} /> : r.kind ? <Mark {...LOOK[r.kind]} size={30} /> : <span aria-hidden className="grid size-[30px] shrink-0 place-items-center text-muted"><Icon name={r.note ? "chevron-right" : "search"} size={18} /></span>}
                <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">{r.title}</span>
                <span className="max-w-[45%] shrink-0 truncate text-[13px] text-muted">{r.note}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}
