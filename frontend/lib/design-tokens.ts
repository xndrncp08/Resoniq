/**
 * The palette for code that can't read CSS variables: canvas drawing, share
 * images and the crash screen. Mirrors `@theme` in app/globals.css, which is
 * the source of truth; docs/design-system.md says what each colour means.
 */
export const colors = {
  bg: "#141210",
  well: "#0B0A09",
  surface: "#1F1C19",
  surface2: "#2B2723",
  line: "#2E2A26",
  lineStrong: "#6B645A",
  ink: "#F4F1EA",
  inkDim: "#D0CBC1",
  muted: "#A8A197",
  copper: "#FF8A3D", // position: a knob's pointer, a playhead
  signal: "#4FD3B8", // sound you can hear right now
} as const;
