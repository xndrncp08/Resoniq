"use client";

import Link from "next/link";

import { useEffect, useState } from "react";
import type { ToneRecipe } from "@/types/tone";
import type { StoredToneData } from "@/lib/tone-recipe";
import Icon from "@/components/icons/Icon";
import { Button } from "@/components/app/ui";
import AmpPanel from "@/components/tone/AmpPanel";
import Pedalboard from "@/components/tone/Pedalboard";
import RecipeSummary from "@/components/tone/RecipeSummary";
import SignalMonitor from "@/components/tone/SignalMonitor";
import SignalChain from "@/components/tone/SignalChain";
import MeasurementsPanel from "@/components/tone/MeasurementsPanel";
import type { EngineAnalysis } from "@/types/engine";
import Feedback from "@/components/ui/Feedback";
import { MAX_TONE_NAME_LENGTH } from "@/lib/tone-validation";
import { soundOf } from "@/lib/stores/rig-store";
import { RigStoreProvider, useRig, useRigStore } from "@/components/tone/RigStoreProvider";

export default function ToneDashboard(props: { songId: string; sectionId?: string; initialRecipe: ToneRecipe; measurements?: EngineAnalysis["raw_features"] }) {
  const { amp, cabinet, pickup, pedalboard } = props.initialRecipe;
  return (
    <RigStoreProvider initial={{ amp, cabinet, pickup, pedalboard }}>
      <Dashboard {...props} />
    </RigStoreProvider>
  );
}

/**
 * Every view of the rig (knobs, EQ curve, pedalboard, signal chain,
 * audio preview) reads and writes the same store, so they can't disagree.
 */
function Dashboard({
  songId,
  sectionId,
  initialRecipe,
  measurements,
}: {
  songId: string;
  sectionId?: string;
  initialRecipe: ToneRecipe;
  measurements?: EngineAnalysis["raw_features"];
}) {
  const store = useRigStore();
  const amp = useRig((s) => s.amp);
  const cabinet = useRig((s) => s.cabinet);
  const pickup = useRig((s) => s.pickup);
  const pedalboard = useRig((s) => s.pedalboard);
  const { setAmp, setPickup, setPedalboard, reset } = store.getState();
  const recipe: ToneRecipe = { ...initialRecipe, amp, cabinet, pickup, pedalboard };
  const [toneName, setToneName] = useState(initialRecipe.title.slice(0, MAX_TONE_NAME_LENGTH));
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [saveAttempts, setSaveAttempts] = useState(0);
  const [savedId, setSavedId] = useState<string | null>(null);

  // Any edit after a save means the saved copy is behind again.
  useEffect(() => store.subscribe(() => setSaveState((s) => (s === "saved" ? "idle" : s))), [store]);

  async function handleSave() {
    setSaveAttempts((n) => n + 1);
    setSaveState("saving");
    const { confidenceScore, recipeDescription, similarArtists } = initialRecipe;
    const data: StoredToneData = {
      version: 2,
      recipe: { confidenceScore, recipeDescription, ...soundOf(store.getState()), similarArtists },
    };
    try {
      const res = await fetch("/api/tones", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ songId, ...(sectionId && { sectionId }), name: toneName.trim() || initialRecipe.title.slice(0, MAX_TONE_NAME_LENGTH), data }),
      });
      setSaveState(res.ok ? "saved" : "error");
      if (res.ok) setSavedId(((await res.json()) as { tone: { id: string } }).tone.id);
    } catch {
      setSaveState("error");
    }
  }

  return (
    // @container: panels lay out by the space they get, not the viewport.
    <div className="@container space-y-6">
      <div className="flex flex-wrap items-center gap-2 border-y border-line py-4 font-body">
        <label htmlFor="tone-name" className="sr-only">Tone name</label>
        <input
          id="tone-name"
          value={toneName}
          maxLength={MAX_TONE_NAME_LENGTH}
          onChange={(e) => {
            setToneName(e.target.value);
            if (saveState === "saved") setSaveState("idle");
          }}
          className="panel-inset h-10 min-w-0 flex-1 basis-60 rounded-md px-3 text-[15px]"
          placeholder="Name this tone"
        />
        <Button variant="primary" onClick={handleSave} disabled={saveState === "saving"}>{saveState === "saving" ? "Saving…" : saveState === "saved" ? "Saved" : "Save tone"}</Button>
        <p role="status" className="sr-only">{saveState === "saved" ? "Saved to your tones." : ""}</p>
        {saveState === "saved" && savedId && (
          <p className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-sm text-muted">
            Saved as unlisted.
            <Link href={`/t/${savedId}`} className="link">Open it</Link>
            <Link href={`/t/${savedId}/edit`} className="link">Add your real rig</Link>
            <Link href={`/new?tone=${savedId}&category=TONE_COMPARISON`} className="link">Share it in a post</Link>
          </p>
        )}
        {saveState === "error" && <Feedback tone="error" trigger={saveAttempts} className="w-full text-sm">Couldn&apos;t save. Try again.</Feedback>}
      </div>

      {recipe.audioUrl && <SignalMonitor audioUrl={recipe.audioUrl} amp={amp} />}

      <section className="panel p-5" aria-labelledby="chain-heading">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="chain-heading" className="font-display text-lg font-semibold">Signal chain</h2>
          <Button size="sm" variant="ghost" icon="undo" onClick={reset}>Reset to analysis</Button>
        </div>
        <div className="mt-4"><SignalChain recipe={recipe} /></div>
        <div className="mt-5"><Pedalboard pedals={pedalboard} onChange={setPedalboard} /></div>
        {recipe.pedalboard.length > 1 && <p className="mt-3 font-body text-[13px] text-muted">Drag a pedal by its grip to change the order.</p>}
      </section>

      <div className="grid items-start gap-6 @3xl:grid-cols-[1.2fr_1fr]">
        <AmpPanel amp={amp} cabinet={cabinet} pickup={pickup} onAmpChange={setAmp} onPickupChange={setPickup} />
        <RecipeSummary recipe={recipe} />
      </div>

      {measurements && (
        <details className="group border-y border-line">
          <summary className="flex cursor-pointer list-none items-center gap-2 py-4 font-display text-lg font-semibold">
            <Icon name="chevron-right" size={18} className="text-muted transition-transform group-open:rotate-90" /> What was measured
          </summary>
          <div className="pb-5"><MeasurementsPanel features={measurements} /></div>
        </details>
      )}
    </div>
  );
}
