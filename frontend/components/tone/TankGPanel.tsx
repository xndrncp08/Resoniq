import Link from "next/link";
import Icon from "@/components/icons/Icon";
import Dial from "@/components/tone/rig/Dial";
import { buttonClass } from "@/components/app/ui";
import { TANK_G_SLUG, tankGSheet } from "@/lib/devices/tank-g";
import type { RigSpec } from "@/types/rig";

/** The TANK-G faceplate, a knob-by-knob setup sheet, and honest export options. */
export default function TankGPanel({ toneId, rig }: { toneId: string; rig: RigSpec }) {
  const rows = tankGSheet(rig);
  if (!rows.length) return null;
  const num = (setting: string) => (/^\d+(\.\d+)?$/.test(setting) ? Number(setting) : null);
  return (
    <section aria-labelledby="tank-g-h" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="tank-g-h" className="font-display text-lg font-semibold">M-VAVE TANK-G settings</h2>
        <Link href={`/gear/${TANK_G_SLUG}`} className="font-body text-sm link">More TANK-G presets</Link>
      </div>
      <ol aria-label="TANK-G panel settings, LIVE mode" className="panel flex flex-wrap gap-x-3 gap-y-5 p-5">
        {rows.map((r) => <li key={r.control}><Dial label={r.control} value={num(r.setting) ?? r.setting} sweep={300} /></li>)}
      </ol>
      <div role="region" aria-label="Setup sheet" tabIndex={0} className="overflow-x-auto">
        <table className="w-full min-w-[480px] text-left font-body text-sm">
          <caption className="sr-only">Setup sheet</caption>
          <thead><tr className="border-b border-line tabular-nums text-[13px] text-muted"><th scope="col" className="py-2 pr-4">Control</th><th scope="col" className="py-2 pr-4">Setting</th><th scope="col" className="py-2 pr-4">Approximate position</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.control} className="border-b border-line last:border-0"><th scope="row" className="py-2 pr-4 font-medium text-ink">{r.control}</th><td className="py-2 pr-4 tabular-nums text-ink-dim">{r.setting}</td><td className="py-2 pr-4 text-muted">{r.position}</td></tr>)}</tbody>
        </table>
      </div>
      <p className="max-w-3xl font-body text-sm text-muted">
        Values are normalized 0–10 knob positions (5 ≈ noon) on a panel with no printed scale, not native parameter readouts. Multi-zone knobs (MOD FX, DLY MIX, RVB DECAY) pick their effect by zone and switch the module off between zones; the module lights tell you which zone you are in. Amp voicings and IR names can change with firmware.
      </p>
      <div className="flex flex-wrap gap-2">
        <a href={`/api/tones/${toneId}/export?format=sheet`} className={buttonClass("secondary", "md")}><Icon name="download" size={18} /> Setup sheet (.txt)</a>
        <a href={`/api/tones/${toneId}/export`} className={buttonClass("ghost", "md")}><Icon name="download" size={18} /> Resoniq JSON</a>
      </div>
      <p className="font-body text-[13px] text-muted">Neither file is a native M-EFCS preset: M-VAVE&apos;s preset format isn&apos;t documented, so Resoniq doesn&apos;t write one.</p>
    </section>
  );
}
