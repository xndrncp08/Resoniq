import { describe, expect, it, vi } from "vitest";
import { panel, pedalPlan } from "@/components/rig/textures";
import { WORLDS, inkOn } from "@/components/rig/worlds";
import { createGrips } from "@/components/studio/useRig";
import { AMP_DESIGNS, EFFECT_DESIGNS } from "@/lib/studio/patch";

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

describe("the rig's hardware", () => {
  it("every amp's panel fits its switches, knobs, lamp and power switch in a row without touching", () => {
    for (const d of Object.values(AMP_DESIGNS)) {
      const p = panel(d.knobs.length, d.switches.length);
      const row = [p.name, ...p.switches, ...p.knobs, p.jewel, p.power!];
      // The faceplate is 6.2 across; a knob or switch needs about 0.24 of it.
      row.slice(1).forEach((x, i) => expect((x - row[i]) * 6.2, `${d.name} ${i}`).toBeGreaterThan(i ? 0.24 : 0.12));
      expect(row.at(-1)! * 6.2).toBeLessThan(6.1);
    }
  });
  it("every pedal has a control for every setting, all on its face", () => {
    for (const d of Object.values(EFFECT_DESIGNS)) {
      const plan = pedalPlan(d);
      expect(plan.x, d.name).toHaveLength(d.params.length);
      expect(plan.x[0]).toBeGreaterThan(60);
      expect(plan.x.at(-1)!).toBeLessThan(plan.w - 60);
      plan.x.slice(1).forEach((x, i) => expect(x - plan.x[i], d.name).toBeGreaterThan(130));
    }
  });
  it("a pedal's name reads on its own colour", () => {
    for (const color of [...Object.values(EFFECT_DESIGNS).map((d) => d.color), ...Object.values(WORLDS)]) {
      const [a, b] = [luminance(color), inkOn(color) === "#fff" ? 1 : 0].sort((x, y) => y - x);
      expect((a + 0.05) / (b + 0.05), color).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe("controls on top of the 3D ones", () => {
  const element = () => ({ style: { transform: "", setProperty: vi.fn() }, dataset: {} as Record<string, string> }) as unknown as HTMLElement;
  it("puts a control where the scene says, whichever arrives first", () => {
    const g = createGrips(), early = element(), late = element();
    g.ref("amp.gain")(early);
    expect(early.dataset.placed).toBeUndefined();
    g.place("amp.gain", 10, 20, 5);
    expect(early.style.transform).toContain("translate(10px, 20px)");
    g.place("amp.bass", 30, 40, 5);
    g.ref("amp.bass")(late);
    expect(late.style.transform).toContain("translate(30px, 40px)");
    expect(g.size("amp.bass")).toBe(5);
  });
  it("leaves a control alone once it's gone", () => {
    const g = createGrips(), el = element();
    g.ref("mic")(el);
    g.ref("mic")(null);
    g.place("mic", 1, 2, 3);
    expect(el.style.transform).toBe("");
  });
});
