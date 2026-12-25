import { AMP_DESIGNS, type EffectType, type StudioPatch } from "@/lib/studio/patch";
import type { ToneRecipe } from "@/types/tone";

/** Gain on the 0-100 scale recipes use. */
const gainTag = (gain: number) => (gain < 30 ? "Clean" : gain < 55 ? "Crunch" : gain < 75 ? "Overdrive" : "High gain");

/** Filterable tags derived from a recipe's content (nothing is stored). */
export function recipeTags(recipe: ToneRecipe): string[] {
  const tags = [
    gainTag(recipe.amp.gain),
    recipe.amp.family,
    `${recipe.pickup} pickup`,
  ];
  const types = new Set(recipe.pedalboard.filter((p) => p.enabled).map((p) => p.type));
  if (types.has("modulation")) tags.push("Modulation");
  if (types.has("time")) tags.push("Ambient");
  if (types.has("dynamics")) tags.push("Compressed");
  return tags;
}

/** The same tags for a sound that was dialled in or written down rather than analyzed. `amp`: the maker its owner gave, if any. */
export function patchTags(patch: StudioPatch, amp = AMP_DESIGNS[patch.amp.model].name): string[] {
  const has = (...types: EffectType[]) => patch.effects.some((e) => e.on && types.includes(e.type));
  return [
    gainTag(patch.amp.gain * 10),
    amp,
    ...(has("chorus", "phaser", "flanger", "tremolo") ? ["Modulation"] : []),
    ...(has("delay", "reverb") ? ["Ambient"] : []),
    ...(has("compressor") ? ["Compressed"] : []),
  ];
}

/** Text a library search matches against. */
export function recipeSearchText(recipe: ToneRecipe): string {
  return [
    recipe.title,
    recipe.artist,
    recipe.amp.family,
    recipe.amp.model,
    recipe.cabinet.type,
    ...recipe.pedalboard.map((p) => p.name),
    ...recipe.similarArtists,
  ]
    .join(" ")
    .toLowerCase();
}
