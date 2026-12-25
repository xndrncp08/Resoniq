"use client";

import InfiniteList from "@/components/social/InfiniteList";
import ToneTile from "@/components/tone/ToneTile";
import type { ToneView } from "@/lib/tones";
import type { ReactNode } from "react";

export default function ToneList({ endpoint, initial, cursor, empty }: { endpoint: string; initial: ToneView[]; cursor: string | null; empty?: ReactNode }) {
  return <InfiniteList endpoint={endpoint} initial={initial} initialCursor={cursor} empty={empty} className="tiles" render={(t) => <ToneTile tone={t} />} />;
}
