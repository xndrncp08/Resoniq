import Skeleton from "@/components/ui/Skeleton";

/**
 * Shown the moment a link is followed inside the app shell, while the page renders on the server.
 * Next prefetches this boundary for links in view, so navigation responds instantly.
 * A title and hairline rows, because that is what most pages are.
 */
export default function Loading({ label = "Loading" }: { label?: string }) {
  return (
    <div role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">{label}</span>
      <Skeleton className="h-8 w-48" />
      <Skeleton className="mt-3 h-4 w-full max-w-sm" />
      <div className="rows mt-8 border-y border-line">
        {Array.from({ length: 6 }, (_, i) => <div key={i} className="space-y-2 py-4"><Skeleton className="h-4 w-1/3" /><Skeleton className="h-3 w-1/2" /></div>)}
      </div>
    </div>
  );
}
