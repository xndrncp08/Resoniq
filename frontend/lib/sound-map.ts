/**
 * The sound map: every tone placed by how driven it is (left to right) and how
 * much space is around it (bottom to top), from its Tone DNA. Spots run 0–100
 * each way. Shared by the browser and the server.
 */
export type Spot = { x: number; y: number };

const pct = (v: number) => Math.round(Math.max(0, Math.min(1, v)) * 100);
/** Drive is stretched over the range amps really cover. Space is square-rooted: a little reverb is easier to hear than a little more of a lot. */
export const spotOf = (dna: { drive: number; space: number }): Spot => ({ x: pct(dna.drive / 0.75), y: pct(Math.sqrt(Math.max(0, dna.space))) });

export function parseSpot(v: string | null | undefined): Spot | undefined {
  const m = /^(\d{1,3}),(\d{1,3})$/.exec(v ?? "");
  return m ? { x: Math.min(100, Number(m[1])), y: Math.min(100, Number(m[2])) } : undefined;
}
export const spotParam = (s: Spot) => `${Math.round(s.x)},${Math.round(s.y)}`;

export const DRIVES = [{ name: "Clean", upTo: 15, at: 4 }, { name: "Edge of breakup", upTo: 45, at: 32 }, { name: "Crunch", upTo: 72, at: 60 }, { name: "High gain", upTo: 100, at: 88 }] as const;
const SPACES = [{ name: "dry", upTo: 25 }, { name: "a little room", upTo: 50 }, { name: "spacious", upTo: 75 }, { name: "washed", upTo: 100 }] as const;
/** "Crunch, spacious" */
export const describeSpot = ({ x, y }: Spot) => `${DRIVES.find((d) => x <= d.upTo)!.name}, ${SPACES.find((s) => y <= s.upTo)!.name}`;

export const spotDistance = (a: Spot, b: Spot) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
/** Nearest first; the order given breaks ties. */
export const nearestFirst = <T extends Spot>(points: T[], to: Spot): T[] => points.map((p, i) => ({ p, i, d: spotDistance(p, to) })).sort((a, b) => a.d - b.d || a.i - b.i).map((e) => e.p);
