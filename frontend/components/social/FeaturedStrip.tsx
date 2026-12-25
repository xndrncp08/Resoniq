import Link from "next/link";
import { compact } from "@/components/app/ui";
import { featured } from "@/lib/admin/curation";
import MusicianRow from "@/components/social/MusicianRow";
import PostCard from "@/components/social/PostCard";
import { ToneRows } from "@/components/tone/ToneRow";

/** Staff-curated picks for a placement. Renders nothing until something is featured and still public. */
export default async function FeaturedStrip({ placement, viewerId }: { placement: "LANDING" | "HOME" | "EXPLORE"; viewerId: string | null }) {
  const f = await featured(placement, viewerId);
  if (!f.posts.length && !f.tones.length && !f.users.length && !f.communities.length) return null;
  return (
    <section aria-labelledby={`featured-${placement}`} className="space-y-4">
      <h2 id={`featured-${placement}`} className="font-display text-lg font-semibold">Featured</h2>
      {f.posts.length > 0 && <div className="divide-y divide-line">{f.posts.map((p) => <PostCard key={p.id} post={p} signedIn={!!viewerId} />)}</div>}
      {f.tones.length > 0 && <ToneRows tones={f.tones} />}
      {f.users.length > 0 && <div className="-mx-3 grid sm:grid-cols-2 lg:grid-cols-3">{f.users.map((u) => <MusicianRow key={u.id} u={u} />)}</div>}
      {f.communities.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {f.communities.map((c) => <Link key={c.id} href={`/c/${c.slug}`} className="border-t border-line py-3 hover:bg-surface"><span className="font-display text-lg font-semibold">{c.name}</span><span className="block tabular-nums text-[13px] text-muted">{compact(c.memberCount)} members</span></Link>)}
        </div>
      )}
    </section>
  );
}
