"use client";

import type { AmpSettings, CabinetSettings, PickupPosition } from "@/types/tone";
import Knob from "@/components/ui/tactile/Knob";
import ParametricEQ from "@/components/ui/tactile/ParametricEQ";
import RotarySwitch from "@/components/ui/tactile/RotarySwitch";
import type { Weight } from "@/components/ui/tactile/physics";
import { gainsFromAmp } from "@/lib/eq";

type AmpKnob = keyof Omit<AmpSettings, "family" | "model">;

// Gain is the heavy pot: big jumps in distortion should take deliberate travel.
const AMP_KNOBS: { key: AmpKnob; label: string; weight: Weight }[] = [
  { key: "gain", label: "Gain", weight: "heavy" },
  { key: "bass", label: "Bass", weight: "medium" },
  { key: "mids", label: "Mids", weight: "medium" },
  { key: "treble", label: "Treble", weight: "medium" },
  { key: "presence", label: "Presence", weight: "medium" },
];

const PICKUPS = ["Neck", "Neck/Middle", "Middle", "Bridge/Middle", "Bridge"] as const satisfies readonly PickupPosition[];

/** Amp faceplate + cab + pickup selector. Without onChange handlers it renders read-only. */
export default function AmpPanel({
  amp,
  cabinet,
  pickup,
  onAmpChange,
  onPickupChange,
}: {
  amp: AmpSettings;
  cabinet: CabinetSettings;
  pickup: PickupPosition;
  onAmpChange?: (amp: AmpSettings) => void;
  onPickupChange?: (pickup: PickupPosition) => void;
}) {
  return (
    <div className="panel p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h3 className="font-display text-lg font-semibold">{amp.model}</h3>
          <p className="font-body text-[13px] text-muted">{amp.family}</p>
        </div>
        <div className="text-right font-body text-[13px] text-muted">
          {cabinet.type}
          <br />
          {cabinet.speaker}
        </div>
      </div>

      <div className="mt-6 grid grid-cols-5 justify-items-center gap-2">
        {AMP_KNOBS.map(({ key, label, weight }) => (
          <Knob
            key={key}
            label={label}
            weight={weight}
            value={amp[key]}
            onChange={onAmpChange && ((v) => onAmpChange({ ...amp, [key]: v }))}
          />
        ))}
      </div>

      <div className="mt-5">
        <div className="mb-1 flex items-baseline justify-between font-body text-[13px] text-muted">
          <span>Tone stack{onAmpChange && ": drag a band"}</span>
          <span>100 Hz to 10 kHz</span>
        </div>
        <ParametricEQ gains={gainsFromAmp(amp)} onBandChange={onAmpChange && ((band, knob) => onAmpChange({ ...amp, [band]: knob }))} />
      </div>

      <div className="mt-5">
        <div className="label-engraved mb-2">Pickup</div>
        <RotarySwitch label="Pickup position" options={PICKUPS} value={pickup} onChange={onPickupChange} format={(p) => p.replace("/", " / ")} />
      </div>
    </div>
  );
}
