import { AMP_DESIGNS, EFFECT_DESIGNS, type StudioPatch } from "@/lib/studio/patch";
import { words } from "@/lib/words";
import type { RecipeCore } from "@/types/tone";
import type { RigSpec } from "@/types/rig";

/**
 * The signal path in words: "Big Muff Pi, BigSky into OR15". Stages inside one multi-effects unit go by what they do:
 * "Overdrive, Delay into TANK-G". A sound that exists only as Studio settings goes by the Studio's own gear.
 */
export function chainText(tone: { declared: RigSpec | null; inferred: RecipeCore | null; studio?: StudioPatch | null }) {
  const studio = !tone.declared && !tone.inferred ? tone.studio : null;
  const amp = tone.declared?.amp?.ref?.model ?? tone.inferred?.amp.model ?? (studio ? AMP_DESIGNS[studio.amp.model].name : undefined);
  const pedals = studio
    ? studio.effects.filter((e) => e.on).map((e) => EFFECT_DESIGNS[e.type].name)
    : (tone.declared?.chain ?? []).filter((b) => b.enabled).map((b) => (b.ref && b.ref.model !== amp ? b.ref.model : words(b.category)));
  const shown = pedals.length > 3 ? [...pedals.slice(0, 3), `${pedals.length - 3} more`] : pedals;
  return [shown.join(", "), amp].filter(Boolean).join(" into ");
}
