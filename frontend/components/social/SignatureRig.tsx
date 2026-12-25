import Link from "next/link";
import Icon from "@/components/icons/Icon";
import "@/components/tone/tile.css";
import { WORLDS } from "@/components/rig/worlds";
import ListenButton from "@/components/tone/ListenButton";
import { AmpPicture } from "@/components/tone/ToneTile";
import { AMP_DESIGNS, CAB_DESIGNS, EFFECT_DESIGNS, type StudioPatch } from "@/lib/studio/patch";

// Honest about where the settings come from: only a studio patch is the member's own dialled sound.
const FROM: Record<string, string> = {
  studio: "Dialled in the Amp Studio",
  device: "A TANK-G preset",
  analysis: "Starting point from an analysis",
  rig: "From the rig they described",
  default: "Studio defaults",
};

/** A member's signature tone: the amp it plays through, the chain in order, and a way to hear it. */
export default function SignatureRig({ tone, patch, from }: { tone: { id: string; name: string }; patch: StudioPatch; from: string }) {
  const chain = patch.effects.filter((e) => e.on);
  const names = [...chain.filter((e) => e.placement === "pre").map((e) => EFFECT_DESIGNS[e.type].name), AMP_DESIGNS[patch.amp.model].name, CAB_DESIGNS[patch.cab.model].name, ...chain.filter((e) => e.placement !== "pre").map((e) => EFFECT_DESIGNS[e.type].name)];
  return (
    <section aria-labelledby="signature-h" className="tile rounded-lg font-body" style={{ background: WORLDS[patch.amp.model] }}>
      <h2 id="signature-h"><span className="block text-sm font-semibold">Signature tone</span><span className="tile-name mt-1.5 block"><Link href={`/t/${tone.id}`}>{tone.name}</Link></span></h2>
      <p className="tile-chain">{FROM[from] ?? FROM.default}</p>
      <ol aria-label="Signal chain" className="mt-3 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-sm font-semibold">
        {names.map((name, i, all) => <li key={`${name}-${i}`} className="flex items-center gap-1.5">{name}{i < all.length - 1 && <Icon name="chevron-right" size={12} aria-hidden />}</li>)}
      </ol>
      <Link href={`/studio?tone=${tone.id}`} className="relative z-[2] mt-3 self-start text-sm font-semibold underline underline-offset-4">Open in Studio</Link>
      <AmpPicture model={patch.amp.model} />
      <ListenButton id={tone.id} name={tone.name} patch={patch} />
    </section>
  );
}
