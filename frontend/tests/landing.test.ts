import { describe, expect, it } from "vitest";
import { FLOOR, PAINTS, SETS, WORLDS, paintFor, painted } from "@/components/rig/worlds";

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

describe("landing page colours", () => {
  it("every amp's set carries white lettering", () => {
    for (const [amp, color] of Object.entries(WORLDS)) expect(contrast(color, "#ffffff"), amp).toBeGreaterThanOrEqual(4.5);
  });
  it("every stop carries its own ink", () => {
    const [strings, pedals, , speaker, rig] = SETS;
    for (const c of [strings, speaker, rig]) expect(contrast(c, "#ffffff"), c).toBeGreaterThanOrEqual(4.5);
    expect(contrast(pedals, FLOOR)).toBeGreaterThanOrEqual(4.5);
  });
  it("letters read on every colour a person or community can be given, and the colour sticks", () => {
    for (const c of PAINTS) expect(contrast(c, painted(c).color === "#000" ? "#000000" : "#ffffff"), c).toBeGreaterThanOrEqual(4.5);
    expect(paintFor("mara")).toBe(paintFor("mara"));
    expect(new Set(["bass", "metal", "blues", "indie", "funk", "jazz"].map(paintFor)).size).toBeGreaterThan(3);
  });
});
