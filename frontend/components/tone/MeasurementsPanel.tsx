import type { EngineAnalysis } from "@/types/engine";

type Metric = {
  key: string;
  label: string;
  format: (v: number) => string;
  hint: string;
};

const METRICS: Metric[] = [
  { key: "brightness", label: "Brightness", format: (v) => v.toFixed(2), hint: "Spectral centroid, 0 to 1" },
  { key: "centroid_hz", label: "Centroid", format: (v) => `${Math.round(v).toLocaleString("en-US")} Hz`, hint: "Spectral centre of mass" },
  { key: "rolloff_hz", label: "Rolloff", format: (v) => `${Math.round(v).toLocaleString("en-US")} Hz`, hint: "85% of the energy is below this" },
  { key: "warmth", label: "Warmth", format: (v) => v.toFixed(2), hint: "Energy below 500 Hz, 0 to 1" },
  { key: "saturation", label: "Saturation", format: (v) => v.toFixed(2), hint: "Spectral flatness, 0 to 1" },
  { key: "compression", label: "Compression", format: (v) => v.toFixed(2), hint: "Inverse crest factor, 0 to 1" },
  { key: "percussive_ratio", label: "Percussive share", format: (v) => v.toFixed(2), hint: "Less of it reads as more sustain" },
  { key: "dynamic_range_db", label: "Crest factor", format: (v) => `${v.toFixed(1)} dB`, hint: "Peak to average" },
  { key: "attack_ms", label: "Attack", format: (v) => `${v.toFixed(1)} ms`, hint: "Onset to peak" },
  { key: "decay_db_per_s", label: "Decay", format: (v) => `${v.toFixed(0)} dB/s`, hint: "How fast notes fall away" },
  { key: "estimated_reverb_tail_s", label: "Reverb tail", format: (v) => `${v.toFixed(2)} s`, hint: "A rough estimate, not RT60" },
  { key: "tempo_bpm", label: "Tempo", format: (v) => `${Math.round(v)} BPM`, hint: "Beat tracker estimate" },
  { key: "modulation_rate_hz", label: "Modulation", format: (v) => `${v.toFixed(2)} Hz`, hint: "Volume wobble, if any" },
];

// Which amp settings each measurement feeds in the rules engine
// (python-engine/app/heuristics.py). An LLM-written recipe starts from the same draft.
const DRIVES: Record<string, string> = { brightness: "Mids, treble, presence", warmth: "Bass", saturation: "Gain", compression: "Gain", percussive_ratio: "Gain" };

/** The raw audio measurements the recipe was inferred from, so the numbers behind the guess are visible. */
export default function MeasurementsPanel({ features }: { features: EngineAnalysis["raw_features"] }) {
  const rows = METRICS.filter((m) => typeof features[m.key] === "number");
  return (
    <table className="w-full font-body text-sm">
      <caption className="sr-only">Measured from the recording</caption>
      <thead className="text-left text-[13px] text-muted">
        <tr><th scope="col" className="py-2 pr-4 font-medium">Measured</th><th scope="col" className="py-2 pr-4 font-medium">Value</th><th scope="col" className="hidden py-2 pr-4 font-medium sm:table-cell">What it is</th><th scope="col" className="py-2 font-medium">Sets</th></tr>
      </thead>
      <tbody className="divide-y divide-line border-y border-line">
        {rows.map((m) => (
          <tr key={m.key}>
            <th scope="row" className="py-2 pr-4 text-left font-normal">{m.label}</th>
            <td className="whitespace-nowrap py-2 pr-4 font-semibold tabular-nums">{m.format(features[m.key] as number)}</td>
            <td className="hidden py-2 pr-4 text-muted sm:table-cell">{m.hint}</td>
            <td className="py-2 text-muted">{DRIVES[m.key] ?? ""}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
