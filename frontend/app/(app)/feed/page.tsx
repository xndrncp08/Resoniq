import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import Today, { TodaySkeleton } from "@/components/home/Today";
import { localDay } from "@/lib/local-day";
import { optionalActor } from "@/lib/api";
import { followingFeed, forYouFeed, POST_CATEGORIES, type FeedSort, type TopWindow } from "@/lib/posts";
import { EmptyState, LinkButton, PageHeader, Tabs, Toolbar } from "@/components/app/ui";
import LinkSelect from "@/components/app/LinkSelect";
import PostFeed from "@/components/social/PostFeed";
import SideRail from "@/components/social/SideRail";
import FeaturedStrip from "@/components/social/FeaturedStrip";
import { CATEGORY_META } from "@/components/social/categories";
import GettingStartedCard from "@/components/onboarding/GettingStartedCard";
import { onboardingSteps } from "@/lib/onboarding";

export const metadata: Metadata = { title: "Feed" };

type Search = Promise<{ tab?: string; sort?: string; t?: string; category?: string }>;

const SORT_LABEL = { hot: "Active now", new: "Newest", top: "Most liked" } as const;

export default async function FeedPage({ searchParams }: { searchParams: Search }) {
  const sp = await searchParams;
  const viewer = await optionalActor();
  const tab = sp.tab === "following" && viewer ? "following" : "for-you";
  const sort: FeedSort = sp.sort === "new" || sp.sort === "top" ? sp.sort : tab === "following" ? "new" : "hot";
  const window: TopWindow = (["day", "week", "month", "year", "all"] as const).find((w) => w === sp.t) ?? "week";
  const category = POST_CATEGORIES.find((c) => c === sp.category);
  const q = { sort, window, category, cursor: null, limit: 15 };
  const page = tab === "following" && viewer ? await followingFeed(viewer.id, q) : await forYouFeed(viewer?.id ?? null, q);
  const steps = viewer ? await onboardingSteps(viewer.id) : null;
  const qs = (o: Record<string, string>) => `/feed?${new URLSearchParams({ tab, sort, t: window, ...(category && { category }), ...o })}`;

  return (
    <>
      <PageHeader title="Feed" actions={!viewer && <LinkButton href="/signup" variant="primary">Join Resoniq</LinkButton>}>
        {!viewer && "Join to like performances, save tones and post your own rig."}
      </PageHeader>
    {viewer && tab === "for-you" && !category && !sp.sort && <Suspense fallback={<TodaySkeleton />}><Today userId={viewer.id} day={await localDay()} /></Suspense>}
    <div className="flex gap-12 xl:gap-16">
      <div className="min-w-0 max-w-[720px] flex-1">
        {steps && steps.done < steps.total && <div className="mb-4"><GettingStartedCard done={steps.done} total={steps.total} /></div>}
        <Toolbar>
          <Tabs
            label="Feed"
            items={[
              { href: qs({ tab: "for-you" }), label: viewer ? "For you" : "Everyone", active: tab === "for-you" },
              ...(viewer ? [{ href: qs({ tab: "following", sort: "new" }), label: "Following", active: tab === "following" }] : []),
            ]}
          />
          <div className="flex flex-wrap gap-x-4">
            <LinkSelect label="Show" items={[{ href: qs({ category: "" }), label: "All posts", active: !category }, ...Object.entries(CATEGORY_META).map(([key, meta]) => ({ href: qs({ category: key }), label: meta.label, active: category === key }))]} />
            <LinkSelect label="Sort" items={(["hot", "new", "top"] as const).map((s) => ({ href: qs({ sort: s }), label: SORT_LABEL[s], active: sort === s }))} />
            {sort === "top" && <LinkSelect label="From" items={(["day", "week", "month", "year", "all"] as const).map((w) => ({ href: qs({ t: w }), label: w === "all" ? "All time" : w === "day" ? "Today" : `This ${w}`, active: window === w }))} />}
          </div>
        </Toolbar>
        {tab === "for-you" && sort === "hot" && !category && <FeaturedStrip placement="HOME" viewerId={viewer?.id ?? null} />}
        <PostFeed
          key={`${tab}-${sort}-${window}-${category}`}
          endpoint={`/api/feed?${new URLSearchParams({ tab, sort, t: window, limit: "15", ...(category && { category }) })}`}
          initial={page.items}
          cursor={page.nextCursor}
          signedIn={!!viewer}
          empty={
            <EmptyState icon="feed" title={category ? `No ${CATEGORY_META[category].label.toLowerCase()} posts yet` : tab === "following" ? "Nothing from the people you follow yet" : "No posts yet"} action={<LinkButton href={tab === "following" ? "/explore" : category ? `/new?category=${category}` : "/new?prompt=progress"} variant="primary">{tab === "following" ? "Find musicians" : "Write a post"}</LinkButton>}>
              {tab === "following" ? (
                <>Follow musicians and join <Link className="link" href="/c">communities</Link>; their posts appear here, newest first.</>
              ) : (
                "Share something you are learning, ask for a second pair of ears, or find someone to play with."
              )}
            </EmptyState>
          }
        />
      </div>
      <Suspense fallback={<div className="hidden w-[280px] shrink-0 lg:block" />}><SideRail viewerId={viewer?.id ?? null} /></Suspense>
    </div>
    </>
  );
}
