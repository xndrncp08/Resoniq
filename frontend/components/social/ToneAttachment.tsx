import Link from "next/link";
import Icon from "@/components/icons/Icon";
import { Provenance } from "@/components/app/ui";
import type { PostTone } from "@/lib/posts";

/** The "inspect this tone" strip under a performance: what was declared, what was inferred, one tap to the full rig. */
export default function ToneAttachment({ tone }: { tone: PostTone }) {
  return (
    <Link href={`/t/${tone.id}`} className="flex items-center gap-3 rounded-lg bg-surface p-3 transition-colors hover:bg-surface-2">
      <Icon name="tone" size={22} className="ml-1 shrink-0 text-muted" />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-display text-[15px] font-semibold">{tone.name}</span>
        <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5">
          {tone.declared && (
            <>
              <Provenance kind={tone.origin === "generated" ? "generated" : "declared"} />
              <span className="truncate text-[13px] text-ink-dim">
                {[tone.declared.instrument, tone.declared.amp, tone.declared.blocks ? `${tone.declared.blocks} blocks` : null].filter(Boolean).join(", ")}
              </span>
            </>
          )}
          {tone.inferred && (
            <>
              <Provenance kind="inferred" edited={tone.inferred.edited} />
              <span className="truncate text-[13px] text-ink-dim">{tone.inferred.amp}, gain {tone.inferred.gain}</span>
            </>
          )}
        </span>
      </span>
      <Icon name="chevron-right" size={18} className="shrink-0 text-muted" />
    </Link>
  );
}

/** A compact chip drawn over a playing video, linking to the rig used. */
export function RigOverlay({ tone }: { tone: PostTone }) {
  const label = tone.declared ? [tone.declared.instrument, tone.declared.amp].filter(Boolean).join(", ") || tone.name : tone.inferred?.amp ?? tone.name;
  return (
    <Link href={`/t/${tone.id}`} className="absolute left-3 top-3 z-10 inline-flex max-w-[75%] items-center gap-1.5 rounded-md bg-black/75 px-3 py-1.5 font-body text-[13px] text-ink">
      <Icon name={tone.declared ? "declared" : "inferred"} size={14} />
      <span className="truncate">Rig: {label}</span>
    </Link>
  );
}
