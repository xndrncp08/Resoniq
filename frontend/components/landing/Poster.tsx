import type { CSSProperties } from "react";

/**
 * Headlines set like a letterpress gig poster: every line fills the same
 * measure by mixing wide and narrow cuts. `em` is the line's measured width
 * at 1em in that cut, so the type needs no script to fit.
 */
const CUTS = {
  "This page is": { wdth: 125, wght: 800, em: 7.205 },
  "plugged in.": { wdth: 62, wght: 900, em: 3.668 },
  "Step on": { wdth: 125, wght: 850, em: 4.753 },
  "something.": { wdth: 62, wght: 900, em: 3.822 },
  "Turn it up.": { wdth: 62, wght: 900, em: 3.353 },
  "Move": { wdth: 125, wght: 850, em: 3.434 },
  "the mic.": { wdth: 62, wght: 900, em: 2.692 },
  "That’s your": { wdth: 125, wght: 850, em: 6.95 },
  "sound.": { wdth: 62, wght: 900, em: 2.297 },
  "Your turn.": { wdth: 62, wght: 900, em: 3.322 },
  "The rest": { wdth: 125, wght: 850, em: 5.176 },
  "of the set": { wdth: 62, wght: 900, em: 3.099 },
} as const;
export type PosterLine = keyof typeof CUTS;

export default function Poster({ as: Tag = "h2", id, lines, className = "" }: { as?: "h1" | "h2"; id?: string; lines: PosterLine[]; className?: string }) {
  return (
    <Tag id={id} className={`poster ${className}`}>
      <span className="sr-only">{lines.join(" ")}</span>
      {lines.map((line) => {
        const c = CUTS[line];
        return (
          <span key={line} aria-hidden className="poster-line" style={{ "--em": c.em, fontWeight: c.wght, fontVariationSettings: `"wdth" ${c.wdth}` } as CSSProperties}>
            {[...line].map((ch, i) => <span key={i}>{ch}</span>)}
          </span>
        );
      })}
    </Tag>
  );
}
