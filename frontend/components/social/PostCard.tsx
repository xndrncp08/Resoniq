"use client";

import Link from "next/link";
import { useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import Icon from "@/components/icons/Icon";
import { Avatar, compact, IconButton, lengthOf, ManagedCreatorBadge, TimeAgo } from "@/components/app/ui";
import RichText from "@/components/app/RichText";
import MediaGallery from "@/components/media/MediaGallery";
import { SeekProvider } from "@/components/media/seek";
import ToneAttachment, { RigOverlay } from "@/components/social/ToneAttachment";
import ReleaseAttachment from "@/components/social/ReleaseAttachment";
import VoteControl from "@/components/social/VoteControl";
import { CATEGORY_META } from "@/components/social/categories";
import { copyText } from "@/lib/browser";
import { api, errorMessage } from "@/lib/client-api";
import { useServerToggle } from "@/lib/queries/toggle";
import type { PostView } from "@/lib/posts";


// Loaded on first use: the dialog (and its animation runtime) isn't needed until someone reports.
const ReportDialog = dynamic(() => import("@/components/social/ReportDialog"), { ssr: false });
function Menu({ post, onCopy, onReport, onDeleted, onError }: { post: PostView; onCopy: () => Promise<boolean>; onReport: () => void; onDeleted: () => void; onError: (message: string | null) => void }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  async function remove() {
    if (!window.confirm("Delete this post? This can't be undone.")) return;
    setOpen(false);
    onError(null);
    try {
      await api(`/api/posts/${post.id}`, { method: "DELETE" });
    } catch (err) {
      return onError(errorMessage(err));
    }
    onDeleted();
  }
  return (
    <div className="relative">
      <IconButton icon="more" label="Post options" size={36} onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="menu" />
      {open && (
        <div role="menu" className="absolute right-0 top-10 z-30 w-48 overflow-hidden rounded-lg bg-surface-2 p-1 shadow-panel" onMouseLeave={() => setOpen(false)}>
          <button role="menuitem" type="button" className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left font-body text-sm hover:bg-surface-3" onClick={async () => { const ok = await onCopy(); setCopied(ok); setTimeout(() => setOpen(false), ok ? 600 : 0); }}>
            <Icon name="link" size={16} /> {copied ? "Copied" : "Copy link"}
          </button>
          {post.viewer.isAuthor ? (
            <button role="menuitem" type="button" className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left font-body text-sm text-danger hover:bg-danger/10" onClick={remove}>
              <Icon name="trash" size={16} /> Delete post
            </button>
          ) : (
            <button role="menuitem" type="button" className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left font-body text-sm hover:bg-surface-3" onClick={() => { setOpen(false); onReport(); }}>
              <Icon name="flag" size={16} /> Report
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export default function PostCard({ post, signedIn, detail = false, voteMode = "amp" }: { post: PostView; signedIn: boolean; detail?: boolean; voteMode?: "amp" | "updown" }) {
  const router = useRouter();
  const { on: bookmarked, toggle: flipBookmark } = useServerToggle({ scope: `bookmark:${post.id}`, initial: post.viewer.bookmarked, send: (next) => api(`/api/posts/${post.id}/bookmark`, { method: next ? "PUT" : "DELETE" }) });
  const [reporting, setReporting] = useState(false);
  const [reportLoaded, setReportLoaded] = useState(false);
  const [gone, setGone] = useState(false);
  const [expanded, setExpanded] = useState(detail);
  const [linkCopied, setLinkCopied] = useState(false);
  const [uncopied, setUncopied] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const meta = CATEGORY_META[post.category];
  const long = post.body.length > 420;
  if (gone) return null;

  const toggleBookmark = () => (signedIn ? flipBookmark() : router.push(`/login?callbackUrl=/p/${post.id}`));

  async function copyLink() {
    const url = `${location.origin}/p/${post.id}`;
    const ok = await copyText(url);
    setUncopied(ok ? null : url);
    return ok;
  }
  async function share() {
    const url = `${location.origin}/p/${post.id}`;
    if (navigator.share) await navigator.share({ title: post.title ?? `@${post.author.handle} on Resoniq`, url }).catch(() => {});
    else if (await copyLink()) {
      // Desktop browsers without a share sheet: copy, and say so.
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 2000);
    }
  }

  return (
    <SeekProvider>
      <article className="relative py-6" aria-labelledby={`post-${post.id}-by`}>
        {post.status !== "PUBLISHED" && post.viewer.isAuthor && (
          <div className={`mb-4 flex items-center gap-2 rounded-md px-3 py-2 font-body text-sm ${post.status === "HELD" ? "bg-amber/10 text-amber" : "bg-surface-2 text-ink-dim"}`}>
            <Icon name={post.status === "HELD" ? "shield" : "clock"} size={16} />
            {post.status === "HELD"
              ? `Held for review${post.heldReasons.length ? `: ${post.heldReasons.join(", ")}` : ""}. Only you can see it until a moderator approves it.`
              : "Your media is processing. The post goes live when it's ready."}
          </div>
        )}
        <header className="flex items-start gap-3">
          <Link href={`/u/${post.author.handle}`} className="rounded-full" aria-hidden tabIndex={-1}>
            <Avatar user={post.author} size={44} />
          </Link>
          <div className="min-w-0 flex-1">
            <div id={`post-${post.id}-by`} className="flex flex-wrap items-baseline gap-x-2 font-body text-[15px]">
              <Link href={`/u/${post.author.handle}`} className="py-0.5 font-semibold hover:underline">{post.author.name ?? post.author.handle}</Link>
              <TimeAgo iso={post.createdAt} className="text-[13px] tabular-nums text-muted" />
              {post.editedAt && <span className="text-[13px] text-muted">edited</span>}
            </div>
            <p className="flex flex-wrap items-center gap-x-1.5 font-body text-[13px] text-muted">
              {meta?.label}{post.author.managedCreator && !post.community && ","}
              {post.community && <span>in <Link href={`/c/${post.community.slug}`} className="text-ink-dim hover:underline">c/{post.community.slug}</Link>{post.author.managedCreator && ","}</span>}
              {post.author.managedCreator && <ManagedCreatorBadge />}
            </p>
          </div>
          <Menu post={post} onCopy={copyLink} onReport={() => { setReportLoaded(true); setReporting(true); }} onError={setError} onDeleted={() => (detail ? router.push("/feed") : setGone(true))} />
        </header>

        <div className="mt-3 space-y-3">
          {post.title &&
            (detail ? (
              <h1 className="title" style={lengthOf(post.title)}>{post.title}</h1>
            ) : (
              <h2 className="head">
                <Link href={`/p/${post.id}`} className="hover:underline hover:decoration-line-strong hover:underline-offset-4">{post.title}</Link>
              </h2>
            ))}
          {post.body && (
            <div className="font-body text-[15px] max-w-[68ch] leading-relaxed text-ink-dim">
              <RichText timestamps text={expanded || !long ? post.body : `${post.body.slice(0, 420).trimEnd()}…`} />
              {long && !expanded && (
                <button type="button" onClick={() => setExpanded(true)} className="mt-1 font-body text-sm font-medium link">
                  Read more
                </button>
              )}
            </div>
          )}
          <MediaGallery media={post.media} title={post.title ?? undefined} videoOverlay={post.tone ? <RigOverlay tone={post.tone} /> : undefined} />
          {post.release && <ReleaseAttachment postId={post.id} release={post.release} detail={detail} isAuthor={post.viewer.isAuthor} />}
          {post.tone && <ToneAttachment tone={post.tone} />}
          {post.tags.length > 0 && (
            <div className="flex flex-wrap gap-x-3 gap-y-1 font-body text-[13px]">
              {post.tags.map((t) => (
                <Link key={t} href={`/tag/${t}`} className="text-muted hover:text-ink hover:underline">#{t}</Link>
              ))}
            </div>
          )}
        </div>

        <footer className="-ml-2.5 mt-3 flex items-center gap-1">
          <VoteControl url={`/api/posts/${post.id}/vote`} initialVote={post.viewer.vote} initialScore={post.score} initialUps={post.upCount} mode={voteMode} signedIn={signedIn} />
          <Link href={`/p/${post.id}#comments`} className="inline-flex h-9 items-center gap-1.5 rounded-md px-2.5 tabular-nums text-sm text-muted hover:bg-surface-2 hover:text-ink" aria-label={`${post.commentCount} comments`}>
            <Icon name="comment" size={19} /> {compact(post.commentCount)}
          </Link>
          <div className="ml-auto flex items-center">
            <IconButton icon={bookmarked ? "bookmark-filled" : "bookmark"} label={bookmarked ? "Remove bookmark" : "Bookmark"} active={bookmarked} onClick={toggleBookmark} size={36} />
            <IconButton icon={linkCopied ? "check" : "share"} label={linkCopied ? "Link copied" : "Share"} onClick={share} size={36} />
            <span role="status" className="sr-only">{linkCopied ? "Link copied" : ""}</span>
          </div>
        </footer>
        {error && <p role="alert" className="mt-2 font-body text-sm text-danger">{error}</p>}
        {uncopied && <p role="status" className="mt-2 break-words font-body text-sm text-muted">This browser wouldn&apos;t copy it. The link is {uncopied}</p>}
        {reportLoaded && <ReportDialog open={reporting} onClose={() => setReporting(false)} targetType="POST" targetId={post.id} />}
      </article>
    </SeekProvider>
  );
}
