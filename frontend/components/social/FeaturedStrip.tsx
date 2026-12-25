import { featured } from "@/lib/admin/curation";
import CommunitySlab from "@/components/social/CommunitySlab";
import MusicianRow from "@/components/social/MusicianRow";
import PostCard from "@/components/social/PostCard";
import { ToneTiles } from "@/components/tone/ToneTile";

/** Staff-curated picks for a placement. Renders nothing until something is featured and still public. */
export default async function FeaturedStrip({ placement, viewerId }: { placement: "LANDING" | "HOME" | "EXPLORE"; viewerId: string | null }) {
  const f = await featured(placement, viewerId);
  if (!f.posts.length && !f.tones.length && !f.users.length && !f.communities.length) return null;
  return (
    <section aria-labelledby={`featured-${placement}`} className="space-y-4">
      <h2 id={`featured-${placement}`} className="head">Featured</h2>
      {f.posts.length > 0 && <div className="divide-y divide-line">{f.posts.map((p) => <PostCard key={p.id} post={p} signedIn={!!viewerId} />)}</div>}
      {f.tones.length > 0 && <ToneTiles tones={f.tones} />}
      {f.users.length > 0 && <div className="-mx-3 grid sm:grid-cols-2 lg:grid-cols-3">{f.users.map((u) => <MusicianRow key={u.id} u={u} />)}</div>}
      {f.communities.length > 0 && (
        <div className="slabs">
          {f.communities.map((c) => <CommunitySlab key={c.id} c={c} />)}
        </div>
      )}
    </section>
  );
}
