import { prisma } from "@/lib/prisma";
import { patchTags, recipeSearchText, recipeTags } from "@/lib/recipe-tags";
import { patchFromTone } from "@/lib/studio/from-tone";
import type { StudioPatch } from "@/lib/studio/patch";
import { chainText } from "@/lib/tone-chain";
import { recipeCoreFromStored, recipeFromStoredTone, studioPatchFromStored } from "@/lib/tone-recipe";
import type { RigSpec } from "@/types/rig";

/** One of your tones as the library lists it, however it was made: analyzed, dialled in the Studio, or written down as a rig. */
export type LibraryTone = {
  id: string;
  title: string;
  artist: string | null;
  isFavorite: boolean;
  createdAt: string;
  chain: string;
  tags: string[];
  /** Lower-case text the search box matches. */
  search: string;
  /** What it opens as in the Studio: its amp's picture and its play button. */
  patch: StudioPatch;
};

/** Everything a user has made, favorites first. Used by /library. */
export async function loadLibrary(userId: string): Promise<LibraryTone[]> {
  const tones = await prisma.tone.findMany({
    where: { userId },
    orderBy: [{ favorite: "desc" }, { createdAt: "desc" }],
  });

  const songIds = [...new Set(tones.map((t) => t.songId).filter((id): id is string => !!id))];
  const songs = await prisma.song.findMany({
    where: { id: { in: songIds }, userId },
    select: { id: true, title: true, artist: true, createdAt: true },
  });
  const songById = new Map(songs.map((s) => [s.id, s]));

  return tones.map((t) => {
    const song = (t.songId && songById.get(t.songId)) || null;
    const recipe = recipeFromStoredTone(t, song);
    const source = { studio: studioPatchFromStored(t.data), declared: t.rig as RigSpec | null, inferred: recipeCoreFromStored(t.data) };
    const { patch } = patchFromTone(source);
    const chain = chainText(source);
    const tags = recipe ? recipeTags(recipe) : patchTags(patch, source.declared?.amp?.ref?.brand);
    return {
      id: t.id,
      title: t.name,
      artist: song?.artist ?? null,
      isFavorite: t.favorite,
      createdAt: t.createdAt.toISOString(),
      chain,
      tags,
      search: [recipe ? recipeSearchText(recipe) : "", t.name, chain, ...tags].join(" ").toLowerCase(),
      patch,
    };
  });
}
