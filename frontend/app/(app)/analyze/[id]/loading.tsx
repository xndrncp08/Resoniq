import Skeleton from "@/components/ui/Skeleton";

export default function Loading() {
  return (
    <div role="status" aria-busy="true" className="space-y-8">
      <span className="sr-only">Loading the analysis</span>
      <Skeleton className="h-8 w-64" />
      <Skeleton className="h-28" />
      <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]"><Skeleton className="h-72" /><Skeleton className="h-72" /></div>
    </div>
  );
}
