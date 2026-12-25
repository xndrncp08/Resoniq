"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Icon from "@/components/icons/Icon";
import { Button } from "@/components/app/ui";
import { api, errorMessage } from "@/lib/client-api";

/** Inline moderation for staff on a post page. Every action is re-checked and audited on the server. */
export default function ModerationBar({ kind, id, status }: { kind: "post" | "comment"; id: string; status: string }) {
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const removed = status === "REMOVED" || status === "HELD";
  async function act(action: "remove" | "restore") {
    setError(null);
    try {
      await api(`/api/${kind}s/${id}/moderation`, { body: { action, reason } });
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
    }
  }
  return (
    <details open={removed} className="border-y border-line font-body text-sm">
      <summary className={`flex h-11 cursor-pointer items-center gap-2 ${removed ? "text-amber" : "text-muted hover:text-ink"}`}><Icon name="shield" size={16} /> Moderate this {kind} ({status.toLowerCase()})</summary>
      <div className="flex flex-wrap items-center gap-2 pb-3">
      <input value={reason} onChange={(e) => setReason(e.target.value)} aria-label="Reason, shown to the author" placeholder="Reason (shown to the author)" className="panel-inset h-9 min-w-[200px] flex-1 rounded-md px-3 font-body text-sm" />
      {removed && <Button size="sm" onClick={() => act("restore")}>Approve / restore</Button>}
      {status !== "REMOVED" && <Button size="sm" variant="danger" onClick={() => act("remove")} disabled={!reason.trim()}>Remove</Button>}
      {error && <p className="w-full font-body text-sm text-danger">{error}</p>}
      </div>
    </details>
  );
}
