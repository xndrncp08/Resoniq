import type { RecipeCore } from "@/types/tone";

/** Description, confidence and reference artists — framed as a closest match, not a gear ID. */
export default function RecipeSummary({
  recipe,
}: {
  recipe: Pick<RecipeCore, "confidenceScore" | "recipeDescription" | "similarArtists">;
}) {
  return (
    <div className="panel p-5">
      <div className="flex items-center justify-between gap-4">
        <h3 className="font-display text-lg font-semibold">Closest match</h3>
        <p className="font-body text-sm tabular-nums text-muted">Confidence <span className="font-semibold text-ink">{recipe.confidenceScore}%</span></p>
      </div>
      <div
        className="mt-3 h-1 overflow-hidden rounded-full bg-surface-3"
        role="meter"
        aria-label="Heuristic confidence"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={recipe.confidenceScore}
      >
        <div className="h-full bg-ink-dim" style={{ width: `${recipe.confidenceScore}%` }} />
      </div>

      <p className="mt-4 text-pretty font-body text-sm leading-relaxed text-ink-dim">{recipe.recipeDescription}</p>

      {recipe.similarArtists.length > 0 && (
        <div className="mt-5">
          <h4 className="label-engraved mb-1">Similar artists</h4>
          <p className="font-body text-sm text-ink-dim">{recipe.similarArtists.join(", ")}</p>
        </div>
      )}

      <p className="mt-5 font-body text-[13px] text-muted">
        Inferred from the recording&apos;s audio features. Treat it as a starting point to dial in by ear, not the
        artist&apos;s verified rig.
      </p>
    </div>
  );
}
