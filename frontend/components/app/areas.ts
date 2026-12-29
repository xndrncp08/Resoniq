import type { IconName } from "@/components/icons/Icon";

export type Item = { href: string; label: string; match?: string[] };
/** `name` picks the area's colour and equipment in app.css. */
type Area = Item & { name: string; icon: IconName; pages?: Item[] };

/**
 * Five areas, and the pages inside each. An area's pages only show while you
 * are in it, so there are never more than five places to choose between.
 */
export const AREAS: Area[] = [
  { name: "feed", href: "/feed", label: "Feed", icon: "feed", match: ["/p"] },
  {
    name: "discover", href: "/explore", label: "Discover", icon: "explore", match: ["/search", "/tag"],
    pages: [
      { href: "/explore", label: "Overview", match: ["/search", "/tag"] },
      { href: "/music", label: "Music" },
      { href: "/musicians", label: "Musicians" },
      { href: "/c", label: "Communities" },
      { href: "/gear", label: "Gear" },
    ],
  },
  { name: "studio", href: "/studio", label: "Studio", icon: "amp" },
  {
    name: "tones", href: "/tones", label: "Tones", icon: "tone", match: ["/t"],
    pages: [
      { href: "/tones", label: "Browse", match: ["/t"] },
      { href: "/library", label: "Your tones" },
      { href: "/analyze", label: "Analyze a song" },
      { href: "/compare", label: "Compare" },
    ],
  },
  {
    name: "workspace", href: "/workspace", label: "Workspace", icon: "vault",
    pages: [
      { href: "/workspace", label: "Overview" },
      { href: "/riffs", label: "Riffs" },
      { href: "/write", label: "Songs" },
      { href: "/projects", label: "Projects", match: ["/rooms"] },
      { href: "/gigs", label: "Setlists" },
      { href: "/practice", label: "Practice" },
    ],
  },
];
/** Every page by name, for the search box. */
export const PAGES = AREAS.flatMap((a) => (a.pages ? a.pages.map((p) => ({ href: p.href, title: p.label === "Overview" ? a.label : p.label })) : [{ href: a.href, title: a.label }]));
