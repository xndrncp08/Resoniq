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
