import { NextResponse } from "next/server";
import { enforceRateLimit, optionalActor, route } from "@/lib/api";
import { clientIp, RATE_LIMITS } from "@/lib/rate-limit";
import { quickSearch } from "@/lib/search";

/** ?q= A few places to jump to while typing: the viewer's own work first, then everything public. */
export const GET = route("search.quick", async (req) => {
  await enforceRateLimit("social-read", clientIp(req), RATE_LIMITS.socialRead);
  const q = new URL(req.url).searchParams.get("q")?.trim().slice(0, 100) ?? "";
  if (q.length < 2) return NextResponse.json({ hits: [] });
  return NextResponse.json({ hits: await quickSearch(q, (await optionalActor())?.id ?? null) });
});
