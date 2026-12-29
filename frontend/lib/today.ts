import { prisma } from "@/lib/prisma";
import { tonesForYou } from "@/lib/for-you";
import { ofTheDay } from "@/lib/local-day";
import { practiceOrder, songReadiness } from "@/lib/practice";
import { listPassages, type PassageView } from "@/lib/practice-ladder";
import { nextShow } from "@/lib/setlists";

/** How the songs being worked up for a show are coming along: "1 song at tempo, 2 still climbing". Null when none has a passage. */
export function showReadiness(titles: string[], passages: PassageView[]): string | null {
  const worked = titles.flatMap((t) => songReadiness(t, passages) ?? []);
  const ready = worked.filter((s) => s.ready).length;
  const climbing = worked.length - ready;
  const songs = (n: number) => `${n} song${n === 1 ? "" : "s"}`;
  if (!worked.length) return null;
  return !ready ? `${songs(climbing)} still climbing` : `${songs(ready)} at tempo${climbing ? `, ${climbing} still climbing` : ""}`;
}

// Stored JSON, read leniently: these only decorate a card.
const numbers = (v: unknown) => (Array.isArray(v) ? v.filter((x) => typeof x === "number") : []);
const names = (v: unknown) => (Array.isArray(v) ? v.flatMap((s) => (typeof s?.name === "string" && s.name ? [s.name as string] : [])) : []);

/** What's worth picking up an instrument for today: the next show, the passage that's waited longest, the last unfinished idea and one tone to try. */
export async function todayFor(userId: string, day: string) {
  const [passages, show, riff, song, picks] = await Promise.all([
    listPassages(userId),
    nextShow(userId, day),
    prisma.riff.findFirst({ where: { ownerId: userId, stage: { in: ["IDEA", "DEVELOPING"] } }, orderBy: { updatedAt: "desc" }, select: { id: true, title: true, updatedAt: true, takes: { where: { status: "READY" }, orderBy: { createdAt: "desc" }, select: { peaks: true } } } }),
    prisma.songCanvas.findFirst({ where: { ownerId: userId }, orderBy: { updatedAt: "desc" }, select: { id: true, title: true, updatedAt: true, sections: true } }),
    tonesForYou(userId, 12),
  ]);
  const idea = riff && (!song || riff.updatedAt >= song.updatedAt)
    ? { kind: "Riff" as const, href: `/riffs/${riff.id}`, title: riff.title, note: riff.takes.length ? `${riff.takes.length} take${riff.takes.length === 1 ? "" : "s"} so far` : "Nothing recorded yet", peaks: numbers(riff.takes[0]?.peaks) }
    : song ? { kind: "Song" as const, href: `/write/${song.id}`, title: song.title, note: "Still being written", parts: names(song.sections) } : null;
  return { practice: practiceOrder(passages)[0] ?? null, show: show && { ...show, readiness: showReadiness(show.titles, passages) }, idea, tone: ofTheDay(picks, day) ?? null };
}
