import { prisma } from "@/lib/prisma";
import { viewerInterests } from "@/lib/profiles";
import { dnaOfStored, nearestTones } from "@/lib/similar-tones";
import { listedToneWhere, listTones, toneIdsMatching, tonesByIds, viewableToneWhere, type ToneView } from "@/lib/tones";

/** A tone worth trying and the plain reason for it. */
export type TonePick = { tone: ToneView; why: string | null };

const SEEDS = 5;
const SEED = { id: true, name: true, data: true, rig: true } as const;

/** One from each list in turn, each tone once, so no single reason takes over. */
export function interleave<T extends { id: string }>(lists: T[][]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (let i = 0; i < Math.max(0, ...lists.map((l) => l.length)); i++) for (const l of lists) if (l[i] && !seen.has(l[i].id)) { seen.add(l[i].id); out.push(l[i]); }
  return out;
}

/**
 * Tones close to the last few a musician made or saved. Before there are any,
 * tones that mention the genres they play; before that, the most saved.
 * Never one they made or already have.
 */
export async function tonesForYou(userId: string, limit = 8): Promise<TonePick[]> {
  const [made, saved, me] = await Promise.all([
    prisma.tone.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: SEEDS, select: { ...SEED, createdAt: true } }),
    prisma.toneSave.findMany({ where: { userId, tone: viewableToneWhere(userId) }, orderBy: { createdAt: "desc" }, take: SEEDS, select: { createdAt: true, tone: { select: SEED } } }),
    viewerInterests(userId),
  ]);
  const seeds = [...made.map(({ createdAt, ...tone }) => ({ createdAt, tone })), ...saved].sort((a, b) => +b.createdAt - +a.createdAt).slice(0, SEEDS);
  const fresh = { userId: { not: userId }, saves: { none: { userId } } };
  let lists: { id: string; why: string | null }[][] = [];
  if (seeds.length) {
    lists = await Promise.all(seeds.map(async ({ tone }) => (await nearestTones(dnaOfStored(tone), { exclude: tone.id, notFor: userId, limit })).map((h) => ({ id: h.id, why: `Close to ${tone.name}` }))));
  } else if (me?.genres.length) {
    // Someone who only plays bass gets bass tones.
    const bass = me.instruments.includes("bass") && !me.instruments.some((i) => i.endsWith("guitar") || i === "extended-range");
    lists = await Promise.all(me.genres.slice(0, SEEDS).map(async (g) => {
      const ids = await toneIdsMatching(`${bass ? "bass " : ""}${g.replace(/-/g, " ")}`);
      const rows = await prisma.tone.findMany({ where: { AND: [listedToneWhere, { id: { in: ids } }, fresh] }, orderBy: [{ saveCount: "desc" }, { id: "asc" }], take: limit, select: { id: true } });
      return rows.map(({ id }) => ({ id, why: `For ${g.replace(/-/g, " ")}` }));
    }));
  }
  const picks = interleave(lists).slice(0, limit);
  if (!picks.length) return (await listTones(userId, { sort: "popular", cursor: null, limit }, { AND: [listedToneWhere, fresh] })).items.map((tone) => ({ tone, why: null }));
  const tones = new Map((await tonesByIds(picks.map((p) => p.id), userId)).map((t) => [t.id, t]));
  return picks.flatMap(({ id, why }) => (tones.has(id) ? [{ tone: tones.get(id)!, why }] : []));
}
