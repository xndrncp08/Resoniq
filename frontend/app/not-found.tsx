import type { Metadata } from "next";
import { LinkButton } from "@/components/app/ui";

export const metadata: Metadata = { title: "Not found" };

export default function NotFound() {
  return (
    <main id="main" className="frame py-20 font-body">
      <h1 className="font-display text-display-sm font-semibold">Page not found</h1>
      <p className="mt-2 max-w-[56ch] text-ink-dim">It may have been deleted, made private, or the link is wrong.</p>
      <div className="mt-6 flex gap-2">
        <LinkButton href="/feed" variant="primary">Go to the feed</LinkButton>
        <LinkButton href="/search">Search</LinkButton>
      </div>
    </main>
  );
}
