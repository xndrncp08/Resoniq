import Link from "next/link";
import "@/components/tone/tile.css";
import Icon from "@/components/icons/Icon";
import { Provenance } from "@/components/app/ui";
import { WORLDS } from "@/components/rig/worlds";
import ListenButton from "@/components/tone/ListenButton";
import { AmpPicture } from "@/components/tone/ToneTile";
import type { PostTone } from "@/lib/posts";

/** The tone on a post: hear it, see what was declared or inferred, one tap to the full rig. */
export default function ToneAttachment({ tone }: { tone: PostTone }) {
  const { model } = tone.patch.amp;
  const facts = tone.declared ? [tone.declared.instrument, tone.declared.amp, tone.declared.blocks ? `${tone.declared.blocks} blocks` : null] : tone.inferred ? [tone.inferred.amp, `gain ${tone.inferred.gain}`] : [];
  return (
    <div className="strip font-body" style={{ background: WORLDS[model] }}>
      <ListenButton id={tone.id} name={tone.name} patch={tone.patch} />
      <div className="min-w-0 py-1">
        <p className="strip-name"><Link href={`/t/${tone.id}`}>{tone.name}</Link></p>
        <p className="mt-1 text-sm">{facts.filter(Boolean).join(", ")}</p>
        <p className="mt-0.5 flex flex-wrap gap-x-3 text-[13px]">
          {tone.declared && <Provenance kind={tone.origin === "generated" ? "generated" : "declared"} />}
          {tone.inferred && <Provenance kind="inferred" edited={tone.inferred.edited} />}
        </p>
      </div>
      <AmpPicture model={model} className="strip-amp" />
    </div>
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
