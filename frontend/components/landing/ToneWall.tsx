import { patchFromTone } from "@/lib/studio/from-tone";
import ToneTile from "@/components/tone/ToneTile";
import type { AmpModelId } from "@/lib/studio/patch";
import type { ToneView } from "@/lib/tones";

/** Real tones from the library, as many different amps as there are. */
export default function ToneWall({ tones, count }: { tones: ToneView[]; count: number }) {
  const seen: Partial<Record<AmpModelId, number>> = {};
  const wall = tones
    .map((t) => { const { model } = patchFromTone(t).patch.amp; return { t, nth: (seen[model] = (seen[model] ?? 0) + 1) }; })
    .sort((a, b) => a.nth - b.nth)
    .slice(0, count);
  return <ul className="wall">{wall.map(({ t }) => <li key={t.id}><ToneTile tone={t} hear={false} /></li>)}</ul>;
}
