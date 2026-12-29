import { beforeEach, expect, it } from "vitest";
import { actorFor, makeUser, prisma, resetDb } from "./db";
import { tonesForYou } from "@/lib/for-you";
import { decodeCursor } from "@/lib/pagination";
import { quickSearch, searchTones } from "@/lib/search";
import { createSetlist, nextShow, parseSetlist } from "@/lib/setlists";
import { listTones, setToneSaved, soundPoints, tonesNear } from "@/lib/tones";
import { defaultPatch, type AmpModelId } from "@/lib/studio/patch";
import { todayFor } from "@/lib/today";

beforeEach(resetDb);

const user = (name: string) => makeUser({ handle: `${name}_player` });
const patch = (model: AmpModelId, gain: number) => { const p = defaultPatch(model); return { ...p, amp: { ...p.amp, gain }, effects: [] }; };
const tone = (userId: string, name: string, model: AmpModelId, gain: number, extra: object = {}) =>
  prisma.tone.create({ data: { userId, name, visibility: "PUBLIC", data: { version: 2, studio: patch(model, gain) } as object, ...extra }, select: { id: true } }).then((t) => t.id);

it("puts tones on the map by how they sound and pages outward from a spot", async () => {
  const u = await user("maker");
  const clean = await tone(u.id, "Glass", "lumen", 1);
  const heavy = await tone(u.id, "Wall", "basalt", 9);
  await tone(u.id, "Secret", "basalt", 9, { visibility: "PRIVATE" });
  const points = await soundPoints({});
  expect(points.map((p) => p.name).sort()).toEqual(["Glass", "Wall"]);
  const at = (id: string) => points.find((p) => p.id === id)!;
  expect(at(clean).x).toBeLessThan(at(heavy).x);
  const q = { sort: "new" as const, cursor: null, limit: 1, near: { x: 0, y: 0 } };
  const first = await tonesNear(null, q);
  expect(first.items.map((t) => t.id)).toEqual([clean]);
  const second = await tonesNear(null, { ...q, cursor: decodeCursor(first.nextCursor) });
  expect(second.items.map((t) => t.id)).toEqual([heavy]);
  expect(second.nextCursor).toBeNull();
});

it("finds a tone by the artist, style or gear it mentions, and treats wildcards as text", async () => {
  const u = await user("maker");
  const id = await tone(u.id, "Sunday", "lumen", 2, { rig: { version: 1, amp: { ref: { brand: "Fender", model: "Twin Reverb" }, settings: {} }, chain: [], references: { genres: ["Blues"], artists: ["B. B. King"] } } });
  await tone(u.id, "Other", "basalt", 9);
  for (const q of ["blues", "king", "twin blues", "FENDER"]) {
    expect((await listTones(null, { sort: "new", q, cursor: null, limit: 10 })).items.map((t) => t.id)).toEqual([id]);
    expect((await searchTones(q, null)).map((t) => t.id)).toEqual([id]);
  }
  for (const q of ["%", "_", "blues metal", "\\"]) expect((await listTones(null, { sort: "new", q, cursor: null, limit: 10 })).items).toEqual([]);
});

it("suggests what's close to the tones someone keeps, says why, and never what they already have", async () => {
  const [me, maker] = [await user("me"), await user("maker")];
  const kept = await tone(maker.id, "Kept clean", "lumen", 1);
  const near = await tone(maker.id, "Another clean", "lumen", 1.5);
  const far = await tone(maker.id, "Heavy", "basalt", 9);
  // Nothing to go on yet: just what's there, without a made-up reason.
  expect((await tonesForYou(me.id)).every((p) => p.why === null)).toBe(true);
  await setToneSaved(await actorFor(me), kept, true);
  await tone(me.id, "My own", "lumen", 1);
  const picks = await tonesForYou(me.id);
  expect(picks.map((p) => p.tone.id)).toEqual([near, far]);
  expect(picks[0].why).toMatch(/^Close to (Kept clean|My own)$/);
});

it("jumps to your own work, and only yours", async () => {
  const [me, other] = [await user("me"), await user("other")];
  await prisma.riff.create({ data: { ownerId: me.id, title: "Coast verse" } });
  await prisma.riff.create({ data: { ownerId: other.id, title: "Coast secret" } });
  await prisma.practicePassage.create({ data: { userId: other.id, title: "Coast solo", targetBpm: 100 } });
  await tone(other.id, "Coast private", "lumen", 1, { visibility: "PRIVATE" });
  await tone(other.id, "Coast public", "lumen", 1);
  expect((await quickSearch("coast", me.id)).map((h) => h.title)).toEqual(["Coast verse", "Coast public"]);
  expect((await quickSearch("coast", null)).map((h) => h.title)).toEqual(["Coast public"]);
});

it("gathers today: the show still to come, the passage that's waited, the last idea", async () => {
  const me = await user("me");
  const show = (name: string, date: string) => createSetlist(me.id, parseSetlist({ name, date, items: [{ id: "a", title: "Coast Road" }, { id: "b", title: "Encore" }] }));
  await show("Past", "2026-05-19");
  await show("Later", "2026-06-01");
  await show("Tonight", "2026-05-20");
  expect((await nextShow(me.id, "2026-05-20"))?.name).toBe("Tonight");
  expect(await nextShow(me.id, "2026-06-02")).toBeNull();
  await prisma.practicePassage.create({ data: { userId: me.id, title: "Coast Road solo", targetBpm: 100, takes: { create: { bpm: 100, clean: true } } } });
  await prisma.practicePassage.create({ data: { userId: me.id, title: "Scales", targetBpm: 160 } });
  await prisma.riff.create({ data: { ownerId: me.id, title: "Half an idea" } });
  await prisma.riff.create({ data: { ownerId: me.id, title: "Finished", stage: "READY" } });
  const today = await todayFor(me.id, "2026-05-20");
  expect(today.show).toMatchObject({ name: "Tonight", readiness: "1 song at tempo" });
  expect(today.practice).toMatchObject({ due: true, passage: { title: "Scales" } });
  expect(today.idea).toMatchObject({ kind: "Riff", title: "Half an idea" });
  expect((await todayFor((await user("new")).id, "2026-05-20"))).toMatchObject({ practice: null, show: null, idea: null });
});
