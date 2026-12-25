import type { ReactNode } from "react";
import Dial from "@/components/tone/rig/Dial";
import type { GearRef, RigBlock, RigSpec } from "@/types/rig";

const gear = (r?: GearRef) => (r ? [r.brand, r.model].filter(Boolean).join(" ") : null);
const words = (s: string) => s[0].toUpperCase() + s.slice(1).replace(/-/g, " ");

type Stage = { name: string; role: string; off?: boolean; settings?: Record<string, number | string> };

function StageRow({ stage, step }: { stage: Stage; step: number }) {
  const settings = Object.entries(stage.settings ?? {});
  return (
    <li className="grid grid-cols-[1.75rem_minmax(0,1fr)] gap-x-2 gap-y-3 py-4 font-body md:grid-cols-[1.75rem_240px_minmax(0,1fr)]">
      <span className="pt-0.5 text-[13px] tabular-nums text-muted" aria-hidden>{step}</span>
      <span className={stage.off ? "opacity-80" : ""}>
        <span className="block text-[15px] font-semibold leading-snug">{stage.name}</span>
        <span className="block text-[13px] text-muted">{stage.role}{stage.off && ", bypassed"}</span>
      </span>
      {settings.length > 0 && <span className={`col-start-2 flex flex-wrap gap-x-2 gap-y-3 md:col-start-3 ${stage.off ? "opacity-80" : ""}`}>{settings.map(([k, v]) => <Dial key={k} label={k} value={v} />)}</span>}
    </li>
  );
}

function Notes({ title, children }: { title: string; children: ReactNode }) {
  return <div className="max-w-[68ch]"><h3 className="label-engraved mb-1">{title}</h3><p className="whitespace-pre-wrap font-body text-[15px] leading-relaxed text-ink-dim">{children}</p></div>;
}

/**
 * The creator-declared rig as a numbered signal path, input to output:
 * instrument, pedals in front, amp, loop effects, cab. One row per device, so
 * the order and every setting read the same on a phone as on a desktop.
 */
export default function RigBoard({ rig }: { rig: RigSpec }) {
  const block = (b: RigBlock): Stage => ({
    name: gear(b.ref) ?? words(b.category),
    role: `${words(b.category)}${b.placement === "loop" ? ", in the effects loop" : ""}`,
    off: !b.enabled,
    settings: b.params,
  });
  const stages: Stage[] = [
    ...(rig.instrument ? [{ name: gear(rig.instrument.ref) ?? words(rig.instrument.kind.toLowerCase()), role: [rig.instrument.kind === "BASS" ? "Bass" : "Guitar", rig.instrument.pickupPosition && `${rig.instrument.pickupPosition} pickup`, rig.instrument.tuning].filter(Boolean).join(", ") }] : []),
    ...rig.chain.filter((b) => b.placement !== "loop").map(block),
    ...(rig.amp ? [{ name: gear(rig.amp.ref) ?? "Amp", role: ["Amp", rig.amp.channel].filter(Boolean).join(", "), settings: rig.amp.settings }] : []),
    ...rig.chain.filter((b) => b.placement === "loop").map(block),
    ...(rig.cab ? [{ name: gear(rig.cab.ref) ?? "Cab", role: ["Cab", rig.cab.speakers, rig.cab.mic].filter(Boolean).join(", ") }] : []),
  ];

  return (
    <div className="space-y-6">
      {stages.length > 0 && <ol aria-label="Signal chain, input to output" className="rows border-y border-line">{stages.map((s, i) => <StageRow key={i} stage={s} step={i + 1} />)}</ol>}
      {rig.notes && <Notes title="Notes">{rig.notes}</Notes>}
      {rig.setupGuide && <Notes title="Setup guide">{rig.setupGuide}</Notes>}
      {rig.references && (
        <dl className="flex flex-wrap gap-x-8 gap-y-3 font-body text-sm">
          {Object.entries(rig.references).map(([k, v]) => <div key={k}><dt className="text-muted">{words(k)}</dt><dd>{(v as string[]).join(", ")}</dd></div>)}
        </dl>
      )}
    </div>
  );
}
