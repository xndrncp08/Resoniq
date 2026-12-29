import Link from "next/link";
import "@/components/tone/tile.css";
import Icon from "@/components/icons/Icon";
import { compact, ManagedCreatorBadge, Provenance } from "@/components/app/ui";
import { WORLDS } from "@/components/rig/worlds";
import ListenButton from "@/components/tone/ListenButton";
import { patchFromTone } from "@/lib/studio/from-tone";
import { chainText } from "@/lib/tone-chain";
import type { ToneView } from "@/lib/tones";

/** The amp a tone opens with in the Studio, as the 3D rig draws it. Decoration: the gear a tone declares is in its words. */
export function AmpPicture({ model, className = "tile-amp" }: { model: keyof typeof WORLDS; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element -- already cut to size
  return <img src={`/rig/amp-${model}.webp`} alt="" width={840} height={440} loading="lazy" decoding="async" className={className} />;
}

/** One tone: its name on the colour of the amp it plays through, whose it is, what's in the chain, and a way to hear it (off on the landing page, whose own rig is already playing). */
export default function ToneTile({ tone, hear = true, why }: { tone: ToneView; hear?: boolean; why?: string | null }) {
  const { patch } = patchFromTone(tone);
  const { model } = patch.amp;
  const by = tone.anonymous ? tone.author.name : `@${tone.author.handle}`;
  return (
    <div className="tile font-body" style={{ background: WORLDS[model] }}>
      <p className="tile-name"><Link href={`/t/${tone.id}`}>{tone.name}</Link></p>
      <p className="tile-by">
        {by}{tone.remixOf && `, remixing ${tone.remixOf.name}`}
        {tone.visibility !== "PUBLIC" && <Icon name={tone.visibility === "PRIVATE" ? "lock" : "link"} size={14} className="shrink-0" title={tone.visibility === "PRIVATE" ? "Private" : "Unlisted"} />}
      </p>
      <p className="tile-chain">{chainText(tone)}</p>
      {why && <p className="tile-why">{why}</p>}
      <p className="tile-facts">
        {tone.origin === "generated" ? <Provenance kind="generated" /> : tone.declared && <Provenance kind="declared" />}
        {tone.inferred && <Provenance kind="inferred" edited={tone.recipeEdited} />}
        {tone.author.managedCreator && tone.origin !== "generated" && <ManagedCreatorBadge />}
        {tone.saveCount > 0 && <span className="tabular-nums">{compact(tone.saveCount)} saved</span>}
      </p>
      <AmpPicture model={model} />
      {hear && <ListenButton id={tone.id} name={tone.name} patch={patch} />}
    </div>
  );
}

export function ToneTiles({ tones }: { tones: ToneView[] }) {
  return <div className="tiles">{tones.map((t) => <ToneTile key={t.id} tone={t} />)}</div>;
}
