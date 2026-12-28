"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import Icon from "@/components/icons/Icon";
import { Button, IconButton, LinkButton } from "@/components/app/ui";
import { copyText } from "@/lib/browser";
import { api, errorMessage } from "@/lib/client-api";
import { useServerToggle } from "@/lib/queries/toggle";

const MENU_ITEM = "flex h-10 w-full items-center gap-3 rounded-md px-3 text-left font-body text-sm text-ink-dim hover:bg-surface-3 hover:text-ink";

const VIS = [["PRIVATE", "Private: only you"], ["UNLISTED", "Unlisted: anyone with the link"], ["PUBLIC", "Public: on your profile and in discovery"]] as const;


// Loaded on first use: the dialog (and its animation runtime) isn't needed until someone reports.
const ReportDialog = dynamic(() => import("@/components/social/ReportDialog"), { ssr: false });
const ToneCardDialog = dynamic(() => import("@/components/tone/ToneCardDialog"), { ssr: false });
export default function ToneActions({ id, name, isOwner, saved, visibility, signedIn }: { id: string; name: string; isOwner: boolean; saved: boolean; visibility: string; signedIn: boolean }) {
  const router = useRouter();
  const { on: isSaved, toggle: flipSaved } = useServerToggle({ scope: `tone-save:${id}`, initial: saved, send: (next) => api(`/api/tones/${id}/save`, { method: next ? "PUT" : "DELETE" }) });
  const [vis, setVis] = useState(visibility);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [reporting, setReporting] = useState(false);
  const [reportLoaded, setReportLoaded] = useState(false);
  const [card, setCard] = useState<boolean | null>(null);
  const gate = () => {
    if (signedIn) return true;
    router.push(`/login?callbackUrl=/t/${id}`);
    return false;
  };

  const save = () => gate() && flipSaved();
  async function remix() {
    if (!gate()) return;
    setBusy(true);
    try {
      const { tone } = await api<{ tone: { id: string } }>(`/api/tones/${id}/remix`, { method: "POST" });
      router.push(`/t/${tone.id}/edit`);
    } catch (err) {
      setMsg(errorMessage(err));
      setBusy(false);
    }
  }
  async function changeVisibility(v: string) {
    const prev = vis;
    setVis(v);
    try {
      await api(`/api/tones/${id}`, { method: "PATCH", body: { visibility: v } });
      router.refresh();
    } catch (err) {
      setVis(prev);
      setMsg(errorMessage(err));
    }
  }
  async function copyLink() {
    const url = `${location.origin}/t/${id}`;
    setMsg((await copyText(url)) ? "Link copied." : `This browser wouldn't copy it. The link is ${url}`);
  }

  return (
    <div className="space-y-2 max-sm:w-full">
      <div className="flex flex-wrap items-center gap-2">
        <LinkButton href={`/studio?tone=${id}`} variant="primary" className="max-sm:w-full">Open in Studio</LinkButton>
        {!isOwner && <Button icon={isSaved ? "bookmark-filled" : "bookmark"} onClick={save}>{isSaved ? "Saved" : "Save tone"}</Button>}
        {isOwner && <LinkButton href={`/t/${id}/edit`}>Edit</LinkButton>}
        {isOwner && <LinkButton href={`/new?tone=${id}`}>Post it</LinkButton>}
        <Button onClick={remix} disabled={busy}>{isOwner ? "Duplicate" : "Remix"}</Button>

        <IconButton icon="more" label="More actions" popoverTarget={`tone-more-${id}`} />
        {/* Less frequent actions; any item closes the menu. */}
        <div id={`tone-more-${id}`} popover="auto" onClick={(e) => (e.target as HTMLElement).closest("a, button") && e.currentTarget.hidePopover()} className="fixed m-auto w-64 rounded-lg bg-surface-2 p-2 text-ink shadow-panel">
          <a href={`/practice?tone=${id}`} className={MENU_ITEM}><Icon name="audio" size={18} /> Practice with it</a>
          <a href={`/compare?a=${id}`} className={MENU_ITEM}><Icon name="compare" size={18} /> Compare with another tone</a>
          <button type="button" className={MENU_ITEM} onClick={() => setCard(true)}><Icon name="image" size={18} /> Share as an image</button>
          <button type="button" className={MENU_ITEM} onClick={copyLink}><Icon name="link" size={18} /> Copy link</button>
          <a href={`/api/tones/${id}/export`} className={MENU_ITEM}><Icon name="download" size={18} /> Export JSON</a>
          {!isOwner && signedIn && <button type="button" className={MENU_ITEM.replace("text-ink-dim", "text-danger")} onClick={() => { setReportLoaded(true); setReporting(true); }}><Icon name="flag" size={18} /> Report tone</button>}
        </div>
      </div>
      {isOwner && (
        <label className="flex flex-wrap items-center gap-2 font-body text-sm text-muted">
          Visibility
          <select value={vis} onChange={(e) => changeVisibility(e.target.value)} className="panel-inset h-9 rounded-md px-3 text-ink">
            {VIS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
      )}
      {msg && <p role="status" className="break-words font-body text-sm text-muted">{msg}</p>}
      {card !== null && <ToneCardDialog id={id} name={name} visibility={vis} open={card} onClose={() => setCard(false)} />}
      {reportLoaded && <ReportDialog open={reporting} onClose={() => setReporting(false)} targetType="TONE" targetId={id} />}
    </div>
  );
}
