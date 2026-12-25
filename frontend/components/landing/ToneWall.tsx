import Link from "next/link";
import { WORLDS } from "@/components/landing/worlds";
import { AMP_LOOKS, brushed, grilleStyle, tolexStyle } from "@/components/studio/looks";
import { chainText } from "@/components/tone/ToneRow";
import { Provenance } from "@/components/app/ui";
import { patchFromTone } from "@/lib/studio/from-tone";
import { AMP_DESIGNS, type AmpModelId } from "@/lib/studio/patch";
import type { ToneView } from "@/lib/tones";

/** An amp head drawn flat, for a tile. */
function Portrait({ model }: { model: AmpModelId }) {
  const look = AMP_LOOKS[model];
  return (
    <span aria-hidden className="portrait" style={tolexStyle(look.tolex, look.grain)}>
      <span className="portrait-grille" style={grilleStyle(look.grille)} />
      <span className="portrait-panel" style={{ background: look.panel.brushed ? brushed(look.panel.background) : look.panel.background }}>
        {AMP_DESIGNS[model].knobs.map((k) => <i key={k.key} />)}
        <b style={{ background: look.jewel }} />
      </span>
    </span>
  );
}

/** Real tones from the library, as many different amps as there are. Each takes the colour and the amp it opens with in the Studio. */
export default function ToneWall({ tones, count }: { tones: ToneView[]; count: number }) {
  const seen: Partial<Record<AmpModelId, number>> = {};
  const wall = tones
    .map((t) => { const model = patchFromTone(t).patch.amp.model; return { t, model, nth: (seen[model] = (seen[model] ?? 0) + 1) }; })
    .sort((a, b) => a.nth - b.nth)
    .slice(0, count);
  return (
    <ul className="wall">
      {wall.map(({ t, model }) => {
        return (
          <li key={t.id} style={{ background: WORLDS[model] }}>
            <Link href={`/t/${t.id}`} className="tile">
              <Portrait model={model} />
              <span className="tile-name">{t.name}</span>
              <span className="tile-by">{t.anonymous ? t.author.name : `@${t.author.handle}`}</span>
              <span className="tile-chain">{chainText(t)}</span>
              {t.origin === "generated" ? <Provenance kind="generated" className="tile-from" /> : t.declared ? <Provenance kind="declared" className="tile-from" /> : t.inferred && <Provenance kind="inferred" edited={t.recipeEdited} className="tile-from" />}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
