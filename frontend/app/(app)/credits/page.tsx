import type { Metadata } from "next";
import { PageHeader } from "@/components/app/ui";
import { PHOTO_CREDITS } from "@/lib/photo-credits";

export const metadata: Metadata = { title: "Credits", description: "Where the photographs and artwork on Resoniq come from." };

export default function CreditsPage() {
  return (
    <div className="max-w-3xl">
      <PageHeader title="Photographs and artwork" />
      <p className="font-body text-ink-dim">
        The studio scenes were generated for Resoniq. Default profile pictures and the amps, cabinets and pedals in the Amp Studio are
        original Resoniq renders.
      </p>
      <ul className="rows mt-8 border-y border-line">
        {PHOTO_CREDITS.map((c) => (
          <li key={c.file} className="grid gap-1 py-3 sm:grid-cols-[1fr_auto] sm:items-center">
            <span className="font-body text-sm text-ink">{c.subject}</span>
            <span className="font-body text-[13px] text-muted">
              {c.license}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
