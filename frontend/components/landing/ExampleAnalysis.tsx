import AmpPanel from "@/components/tone/AmpPanel";
import Pedalboard from "@/components/tone/Pedalboard";
import RecipeSummary from "@/components/tone/RecipeSummary";
import { EXAMPLE_MEASUREMENTS, EXAMPLE_RECIPE, EXAMPLE_SOURCE } from "@/lib/example-analysis";

/** A real analysis in the same read-only components as a shared tone. Nothing here is mocked up; see lib/example-analysis.ts. */
export default function ExampleAnalysis() {
  return (
    <div className="mt-6 space-y-6">
      <p className="max-w-3xl font-body text-sm text-muted">
        The engine&apos;s unedited output for <a href={EXAMPLE_SOURCE.url} className="link">a short metal riff</a> by {EXAMPLE_SOURCE.author} (<a href={EXAMPLE_SOURCE.licenseUrl} className="link">{EXAMPLE_SOURCE.license}</a>), misses included. It reads the gain right, but a player would likely bypass the tremolo and reach for the bridge pickup. That&apos;s why the result is editable.
      </p>
      <div className="grid items-start gap-6 lg:grid-cols-[1.2fr_1fr]">
        <AmpPanel amp={EXAMPLE_RECIPE.amp} cabinet={EXAMPLE_RECIPE.cabinet} pickup={EXAMPLE_RECIPE.pickup} />
        <RecipeSummary recipe={EXAMPLE_RECIPE} />
      </div>
      <Pedalboard pedals={EXAMPLE_RECIPE.pedalboard} />
      <dl className="grid grid-cols-2 gap-x-8 gap-y-3 border-t border-line pt-4 font-body sm:grid-cols-4">
        {EXAMPLE_MEASUREMENTS.map((m) => <div key={m.label}><dt className="text-[13px] text-muted">{m.label}</dt><dd className="font-semibold tabular-nums">{m.value}</dd></div>)}
      </dl>
    </div>
  );
}
