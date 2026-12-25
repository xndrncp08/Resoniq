import { parseStudioPatch, type StudioPatch } from "@/lib/studio/patch";

/** A whole sound in a link: /studio#sound=…. The part after # stays in the browser. */
export const soundHash = (patch: StudioPatch) => `#sound=${encodeURIComponent(JSON.stringify(patch))}`;

/** The sound in an address, or null. Anyone can write a link, so it goes through the same checks as a save. */
export function soundFromHash(hash: string): StudioPatch | null {
  if (!hash.startsWith("#sound=") || hash.length > 20_000) return null;
  try {
    return parseStudioPatch(JSON.parse(decodeURIComponent(hash.slice(7))));
  } catch {
    return null;
  }
}
