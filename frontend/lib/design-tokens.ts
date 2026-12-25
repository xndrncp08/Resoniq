/**
 * The palette for code that can't read CSS variables: canvas drawing, share
 * images and the crash screen. Mirrors `@theme` in app/globals.css, which is
 * the source of truth; docs/design-system.md says what each colour means.
 */
export const colors = {
  bg: "#1B1C1D",
  well: "#131415",
  surface: "#232526",
  surface2: "#2D2F31",
  line: "#333638",
  lineStrong: "#55595C",
  ink: "#EDECE8",
  inkDim: "#C7C7C4",
  muted: "#A0A3A5",
  copper: "#FF8A3D", // position: a knob's pointer, a playhead
  signal: "#4FD3B8", // sound you can hear right now
} as const;
