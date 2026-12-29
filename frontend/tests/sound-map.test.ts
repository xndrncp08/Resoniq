import { describe, expect, it } from "vitest";
import { describeSpot, nearestFirst, parseSpot, spotOf, spotParam } from "@/lib/sound-map";
import { interleave } from "@/lib/for-you";
import { daysBetween, inDays, ofTheDay } from "@/lib/local-day";
import { patchFromRig } from "@/lib/studio/from-tone";

describe("the sound map", () => {
  it("keeps every tone on the map and reads spots back from an address", () => {
    expect(spotOf({ drive: 0, space: 0 })).toEqual({ x: 0, y: 0 });
    expect(spotOf({ drive: 5, space: 5 })).toEqual({ x: 100, y: 100 });
    expect(spotOf({ drive: -1, space: -1 })).toEqual({ x: 0, y: 0 });
    expect(parseSpot(spotParam({ x: 12.4, y: 88.6 }))).toEqual({ x: 12, y: 89 });
    expect(parseSpot("999,5")).toEqual({ x: 100, y: 5 });
    for (const bad of [null, undefined, "", "1", "a,b", "1,2,3", "-1,4", "1.5,2"]) expect(parseSpot(bad)).toBeUndefined();
  });
  it("puts the closest first and keeps the given order for ties", () => {
    const at = (id: string, x: number, y: number) => ({ id, x, y });
    expect(nearestFirst([at("far", 90, 90), at("a", 10, 10), at("b", 10, 10), at("near", 5, 5)], { x: 0, y: 0 }).map((p) => p.id)).toEqual(["near", "a", "b", "far"]);
  });
  it("says where the pick is in words", () => {
    expect(describeSpot({ x: 0, y: 0 })).toBe("Clean, dry");
    expect(describeSpot({ x: 100, y: 100 })).toBe("High gain, washed");
  });
});

it("reads an amp's Volume as its gain when there's no Gain knob", () => {
  const twin = patchFromRig({ amp: { ref: { brand: "Fender", model: "Twin Reverb" }, settings: { Volume: 3, Treble: 6 } }, chain: [] } as never);
  expect(twin.amp).toMatchObject({ model: "lumen", gain: 3 });
  const both = patchFromRig({ amp: { settings: { Gain: 8, Volume: 4 } }, chain: [] } as never);
  expect(both.amp).toMatchObject({ gain: 8, master: 4 });
});

it("takes picks from each reason in turn, once each", () => {
  const l = (...ids: string[]) => ids.map((id) => ({ id }));
  expect(interleave([l("a", "b", "c"), l("b", "d"), []]).map((x) => x.id)).toEqual(["a", "b", "d", "c"]);
  expect(interleave([])).toEqual([]);
});

it("counts days between dates and changes the tone of the day daily", () => {
  expect(daysBetween("2026-12-28", "2027-01-02")).toBe(5);
  expect(daysBetween("2026-03-01", "2026-03-01")).toBe(0);
  expect([0, 1, 4].map(inDays)).toEqual(["Today", "Tomorrow", "In 4 days"]);
  const three = ["2026-05-20", "2026-05-21", "2026-05-22"].map((d) => ofTheDay(["a", "b", "c"], d));
  expect(new Set(three).size).toBe(3);
  expect(ofTheDay([], "2026-05-20")).toBeUndefined();
});
