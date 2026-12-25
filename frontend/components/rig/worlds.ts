import type { AmpModelId } from "@/lib/studio/patch";

/**
 * The colours of the set. Each stop floods the screen with one, and each amp
 * brings its own: picked to flatter its covering, and dark enough for white
 * lettering at 4.5:1 (checked in tests/landing.test.ts).
 */
export const WORLDS: Record<AmpModelId, string> = {
  lumen: "#1d5cab",
  atlas: "#b23c0c",
  juniper: "#0f5040",
  bellwether: "#0c5c6b",
  halcyon: "#7a1128",
  gilded: "#45205f",
  monarch: "#2f4d1f",
  basalt: "#ac124b",
  foundry: "#3b4557",
  prism: "#4a22b0",
};

export const FLOOR = "#141210";
/** Strings, pedals, amp (the amp's own colour), speaker, the whole rig. */
export const SETS = ["#c92a06", "#f7b500", null, "#1a37ba", FLOOR] as const;

const channel = (v: number) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
/** Black or white, whichever reads better on a colour. One of them always clears 4.5:1. */
export function inkOn(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => channel(parseInt(hex.slice(i, i + 2), 16) / 255));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? "#000" : "#fff";
}
