import Link from "next/link";
import { compact } from "@/components/app/ui";
import { painted, paintFor } from "@/components/rig/worlds";

/** A community as a block of its own colour. */
export default function CommunitySlab({ c, joined = false }: { c: { slug: string; name: string; description: string; memberCount: number; postCount: number }; joined?: boolean }) {
  return (
    <Link href={`/c/${c.slug}`} className="slab h-full font-body" style={painted(paintFor(c.slug))}>
      <span className="text-[13px] font-semibold tabular-nums">{joined && "Joined, "}{compact(c.memberCount)} member{c.memberCount === 1 ? "" : "s"}, {compact(c.postCount)} post{c.postCount === 1 ? "" : "s"}</span>
      <span className="head">{c.name}</span>
      <span className="mt-1 line-clamp-2 text-sm leading-snug">{c.description}</span>
    </Link>
  );
}
