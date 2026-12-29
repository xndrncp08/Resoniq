export const PRACTICE_NOTE_KEY = "resoniq.practice.v1";
export const MIN_BPM = 30;
export const MAX_BPM = 240;

/** The fastest tempo played cleanly, or null before the first clean take. */
export function bestClean(takes: { bpm: number; clean: boolean }[]): number | null {
  return takes.reduce<number | null>((best, t) => (t.clean && (best === null || t.bpm > best) ? t.bpm : best), null);
}

/**
 * The tempo to practise next: start around 70% of the target, then climb a
 * few BPM past the best clean take, never beyond the target.
 */
export function nextRung(takes: { bpm: number; clean: boolean }[], target: number, step = 4): number {
  const best = bestClean(takes);
  const start = Math.max(MIN_BPM, Math.round(target * 0.7));
  return best === null ? Math.min(start, target) : Math.min(target, Math.max(best + step, MIN_BPM));
}

/** Where the click goes after logging a take: up a step when it was clean, back a step after two misses in a row at this tempo, otherwise the same again. */
export function tempoAfter(before: { bpm: number; clean: boolean }[], take: { bpm: number; clean: boolean }, target: number, step = 4): number {
  if (take.clean) return Math.max(take.bpm, Math.min(target, take.bpm + step));
  const last = before.at(-1);
  return last && !last.clean && last.bpm === take.bpm ? Math.max(MIN_BPM, take.bpm - step) : take.bpm;
}

type Practised = { targetBpm: number; updatedAt: string; takes: { bpm: number; clean: boolean; createdAt: string }[] };
export const reachedTarget = (p: Pick<Practised, "targetBpm" | "takes">) => (bestClean(p.takes) ?? 0) >= p.targetBpm;
const DAY = 86_400_000;
/**
 * What to practise next, first to last. Passages still short of their target
 * come round every day, the one left longest first; ones at their target come
 * back once a week so they stay there. `due` is false for what's been done.
 */
export function practiceOrder<P extends Practised>(passages: P[], now = Date.now()): { passage: P; due: boolean }[] {
  const at = (p: P) => Date.parse(p.takes.at(-1)?.createdAt ?? p.updatedAt);
  return passages
    .map((passage) => {
      const done = reachedTarget(passage);
      // Half a day, so an evening's practice is due again the next evening whatever the exact hour. A passage with no takes is due at once.
      const due = !passage.takes.length || now - at(passage) >= (done ? 7 * DAY : DAY / 2);
      return { passage, due, done };
    })
    .sort((a, b) => Number(b.due) - Number(a.due) || Number(a.done) - Number(b.done) || at(a.passage) - at(b.passage))
    .map(({ passage, due }) => ({ passage, due }));
}

/** Takes logged on each of the last `days` days, in this device's time zone, oldest first. */
export function practiceDays(passages: { takes: { createdAt: string }[] }[], days = 14, now = new Date()): { date: Date; takes: number }[] {
  const out = Array.from({ length: days }, (_, i) => ({ date: new Date(now.getFullYear(), now.getMonth(), now.getDate() - (days - 1 - i)), takes: 0 }));
  const byDay = new Map(out.map((d) => [d.date.toDateString(), d]));
  for (const p of passages) for (const t of p.takes) { const d = byDay.get(new Date(t.createdAt).toDateString()); if (d) d.takes++; }
  return out;
}

const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
/** Whether a passage is part of a song: "Coast Road solo, bars 9–16" belongs to "Coast Road". */
export const partOf = (passageTitle: string, song: string) => !!norm(song) && `${norm(passageTitle)} `.startsWith(`${norm(song)} `);

/** How ready a song is: the passages worked up for it, and whether every one is clean at its target. Null when none has been. */
export function songReadiness(title: string, passages: (Pick<Practised, "targetBpm" | "takes"> & { title: string })[]) {
  const parts = passages.filter((p) => partOf(p.title, title));
  return parts.length ? { parts: parts.length, ready: parts.every(reachedTarget) } : null;
}

export function tappedTempo(taps: number[]): number | null {
  if (taps.length < 2) return null;
  const gaps = taps.slice(1).map((t, i) => t - taps[i]);
  if (gaps.some((g) => !Number.isFinite(g) || g <= 0 || g > 2000)) return null;
  const bpm = Math.round(60_000 / (gaps.reduce((sum, g) => sum + g, 0) / gaps.length));
  return Math.max(MIN_BPM, Math.min(MAX_BPM, bpm));
}

export function validLoop(a: number, b: number, duration: number): boolean {
  return [a, b, duration].every(Number.isFinite) && a >= 0 && b <= duration && b - a >= 0.25;
}

export function readPracticeNote(raw: string | null): { goal: string; notes: string } {
  try {
    const value = JSON.parse(raw ?? "null");
    return {
      goal: typeof value?.goal === "string" ? value.goal.slice(0, 160) : "",
      notes: typeof value?.notes === "string" ? value.notes.slice(0, 2000) : "",
    };
  } catch {
    return { goal: "", notes: "" };
  }
}

export type Click = { bpm: number; beats: number; volume: number };
/**
 * Timers fill a short buffer; the audio clock determines when each click
 * sounds. `set` changes the tempo from the next click on, without losing the
 * beat. `onBeat` also says which bar it's in, counting from 0.
 */
export function startClickTrack(context: AudioContext, click: Click, onBeat: (beat: number, bar: number) => void) {
  const nodes = new Set<OscillatorNode>();
  const visual: { time: number; beat: number; bar: number }[] = [];
  let now = click;
  let nextTime = context.currentTime + 0.04;
  let beat = 0;
  let bar = 0;
  const tick = () => {
    if (context.state !== "running") return;
    // A stalled tab must never play all the missed beats in a burst.
    if (nextTime < context.currentTime) nextTime = context.currentTime + 0.04;
    while (nextTime < context.currentTime + 0.1) {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.frequency.value = beat === 0 ? 1200 : 800;
      gain.gain.setValueAtTime(0.0001, nextTime);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, now.volume * 0.25), nextTime + 0.002);
      gain.gain.exponentialRampToValueAtTime(0.0001, nextTime + 0.035);
      oscillator.connect(gain);
      gain.connect(context.destination);
      nodes.add(oscillator);
      oscillator.onended = () => { nodes.delete(oscillator); oscillator.disconnect(); gain.disconnect(); };
      oscillator.start(nextTime);
      oscillator.stop(nextTime + 0.04);
      visual.push({ time: nextTime, beat, bar });
      beat++;
      if (beat >= now.beats) { beat = 0; bar++; }
      nextTime += 60 / now.bpm;
    }
    while (visual.length && visual[0].time <= context.currentTime) { const v = visual.shift()!; onBeat(v.beat, v.bar); }
  };
  tick();
  const timer = setInterval(tick, 25);
  return {
    set: (next: Click) => { now = next; },
    stop: () => {
      clearInterval(timer);
      nodes.forEach((node) => { node.stop(); node.disconnect(); });
      nodes.clear();
    },
  };
}
