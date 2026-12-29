import { headers } from "next/headers";

/** Today's date (YYYY-MM-DD) where the visitor is, as far as the host can tell; UTC when it can't. */
export async function localDay(now = new Date()): Promise<string> {
  const timeZone = (await headers()).get("x-vercel-ip-timezone") ?? "UTC";
  try {
    return now.toLocaleDateString("en-CA", { timeZone });
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

const number = (day: string) => Math.round(Date.parse(`${day}T00:00:00Z`) / 86_400_000);
/** Whole days from one date to another. */
export const daysBetween = (from: string, to: string) => number(to.slice(0, 10)) - number(from);
export const inDays = (n: number) => (n === 0 ? "Today" : n === 1 ? "Tomorrow" : `In ${n} days`);
/** Something that changes once a day and goes round everything before it repeats. */
export const ofTheDay = <T>(items: T[], day: string): T | undefined => items[number(day) % items.length];
