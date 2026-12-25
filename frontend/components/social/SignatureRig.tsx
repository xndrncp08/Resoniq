"use client";

import Link from "next/link";
import Icon from "@/components/icons/Icon";
import { LinkButton } from "@/components/app/ui";
import { AmpFace } from "@/components/studio/hardware";
import { AMP_DESIGNS, CAB_DESIGNS, EFFECT_DESIGNS, type StudioPatch } from "@/lib/studio/patch";

// Honest about where the settings come from: only a studio patch is the member's own dialled sound.
const FROM: Record<string, string> = {
  studio: "Dialled in the Amp Studio",
  device: "A TANK-G preset",
  analysis: "Starting point from an analysis",
  rig: "From the rig they described",
  default: "Studio defaults",
};

/**
 * A member's signature tone, drawn as its amp panel (the same hardware as the
 * Amp Studio, read-only) with the signal chain beneath. Plain HTML and SVG,
 * so profiles stay light on phones.
 */
export default function SignatureRig({ tone, patch, from }: { tone: { id: string; name: string }; patch: StudioPatch; from: string }) {
  const amp = AMP_DESIGNS[patch.amp.model];
  const chain = patch.effects.filter((e) => e.on);
  const names = [...chain.filter((e) => e.placement === "pre").map((e) => EFFECT_DESIGNS[e.type].name), amp.name, CAB_DESIGNS[patch.cab.model].name, ...chain.filter((e) => e.placement !== "pre").map((e) => EFFECT_DESIGNS[e.type].name)];

  return (
    <section aria-labelledby="signature-h" >
      <div>
        <AmpFace model={patch.amp.model} amp={patch.amp} knobs={amp.knobs} switches={amp.switches} powered readOnly compact />
      </div>
      <div className="mt-3 space-y-3">
        <div>
          <h2 id="signature-h" className="font-display text-lg font-semibold leading-tight">Signature tone: <Link href={`/t/${tone.id}`} className="hover:underline">{tone.name}</Link></h2>
          <p className="mt-0.5 font-body text-[13px] text-muted">{FROM[from] ?? FROM.default}</p>
        </div>
        <ol aria-label="Signal chain" className="flex flex-wrap items-center gap-1.5 font-body text-[13px]">
          {names.map((name, i, all) => (
            <li key={`${name}-${i}`} className="flex items-center gap-1.5">
              <span className={name === amp.name ? "font-semibold text-ink" : "text-ink-dim"}>{name}</span>
              {i < all.length - 1 && <Icon name="chevron-right" size={12} className="text-muted" aria-hidden />}
            </li>
          ))}
        </ol>
        <div className="flex flex-wrap gap-2">
          <LinkButton href={`/studio?tone=${tone.id}`} size="sm">Open in Studio</LinkButton>
        </div>
      </div>
    </section>
  );
}
