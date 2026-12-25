import { describe, expect, it } from "vitest";
import { defaultPatch, newEffect } from "@/lib/studio/patch";
import { soundFromHash, soundHash } from "@/lib/studio/handoff";

describe("sound links", () => {
  it("carries a sound unchanged", () => {
    const p = { ...defaultPatch("basalt"), effects: [newEffect("fuzz"), newEffect("delay")] };
    expect(soundFromHash(soundHash(p))).toEqual(p);
  });
  it("ignores anything that isn't a valid sound", () => {
    const wild = { ...defaultPatch(), amp: { ...defaultPatch().amp, model: "constructor" } };
    for (const h of ["", "#main", "#sound=", "#sound=%", "#sound=null", "#sound=%7B%7D", soundHash(wild as never), "#sound=" + "a".repeat(30_000)]) expect(soundFromHash(h), h.slice(0, 40)).toBeNull();
  });
});
