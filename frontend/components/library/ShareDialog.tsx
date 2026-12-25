"use client";

import { useRef, useState } from "react";
import Dialog from "@/components/app/Dialog";
import { Button } from "@/components/app/ui";
import Feedback from "@/components/ui/Feedback";

/**
 * Shares a tone's link. Copies to the clipboard when allowed and always
 * shows the URL, so sharing still works when clipboard access is denied.
 */
export default function ShareDialog({ tone, onClose }: { tone: { id: string; title: string } | null; onClose: () => void }) {
  return <Dialog open={!!tone} title="Share tone" onClose={onClose}>{tone && <ShareLink key={tone.id} tone={tone} />}</Dialog>;
}

function ShareLink({ tone }: { tone: { id: string; title: string } }) {
  const input = useRef<HTMLInputElement>(null);
  const [copy, setCopy] = useState<"idle" | "copied" | "failed">("idle");
  const url = `${window.location.origin}/t/${tone.id}`;

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
      setCopy("copied");
    } catch {
      // Permissions or an insecure context; the URL is selected for a manual copy.
      setCopy("failed");
      input.current?.select();
    }
  }

  return (
    <div className="space-y-3 font-body">
      <p className="truncate text-ink-dim">{tone.title}</p>
      <div className="flex gap-2">
        <label className="min-w-0 flex-1"><span className="sr-only">Share link</span><input ref={input} readOnly value={url} onFocus={(e) => e.currentTarget.select()} className="panel-inset h-10 w-full rounded-md px-3 text-base sm:text-sm" /></label>
        <Button variant="primary" icon={copy === "copied" ? "check" : "copy"} onClick={copyLink}>{copy === "copied" ? "Copied" : "Copy"}</Button>
      </div>
      {copy === "failed" && <Feedback tone="notice" className="text-sm">Couldn&apos;t reach the clipboard. The link is selected; copy it with ⌘C / Ctrl+C.</Feedback>}
      <p className="text-[13px] text-muted">Anyone with this link can see the settings, never your audio. <a href={`/t/${tone.id}`} target="_blank" rel="noopener" className="link">Open the page</a></p>
    </div>
  );
}
