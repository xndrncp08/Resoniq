"use client";

import { useEffect, useState } from "react";
import { Button, LinkButton } from "@/components/app/ui";
import { PRACTICE_NOTE_KEY, readPracticeNote } from "@/lib/practice";
import { useUnsavedChanges } from "@/components/app/UnsavedChanges";
import { deviceStorage, hasConsent } from "@/lib/consent";

export default function PracticeNote() {
  const [goal, setGoal] = useState("");
  const [notes, setNotes] = useState("");
  const [status, setStatus] = useState("");
  useEffect(() => {
    // Browser storage is read only after hydration; never overwrite it during mount.
    const frame = requestAnimationFrame(() => {
      try {
        const saved = readPracticeNote(deviceStorage.getItem(PRACTICE_NOTE_KEY));
        setGoal(saved.goal); setNotes(saved.notes);
      } catch { setStatus("Browser storage is unavailable. You can still write here for this visit."); }
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  function save() {
    deviceStorage.setItem(PRACTICE_NOTE_KEY, JSON.stringify({ goal, notes }));
    setStatus(hasConsent("preferences") ? "Saved in this browser." : "Kept for this visit. To keep notes between visits, allow on-device preferences in Cookie settings.");
  }
  useUnsavedChanges({ dirty: status === "Unsaved changes", label: "your practice note", save: async () => save() });

  return (
    <section aria-labelledby="note-h" className="font-body">
      <h2 id="note-h" className="font-display text-lg font-semibold">Practice note</h2>
      <p className="mt-1 max-w-2xl text-sm text-muted">Kept in this browser only. Clear it when you&apos;re done on a shared device.</p>
      <div className="mt-5 grid gap-4 lg:grid-cols-[1fr_1.4fr]">
        <label className="block"><span className="label-engraved">One thing to work on</span><input maxLength={160} value={goal} onChange={(e) => { setGoal(e.target.value); setStatus("Unsaved changes"); }} placeholder="Land the chorus changes cleanly at 80 BPM" className="panel-inset mt-1.5 h-11 w-full rounded-md px-3 text-[15px]" /></label>
        <label className="block"><span className="label-engraved">What worked, and what&apos;s next</span><textarea maxLength={2000} rows={3} value={notes} onChange={(e) => { setNotes(e.target.value); setStatus("Unsaved changes"); }} placeholder="Clean at 70. Rushing the last beat at 80. Next time: two bars, lighter touch." className="panel-inset mt-1.5 w-full resize-y rounded-md p-3 text-[15px]" /></label>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button onClick={save}>Save practice note</Button>
        <LinkButton href="/new?prompt=feedback" variant="ghost">Ask for feedback</LinkButton>
        <Button variant="ghost" onClick={() => { deviceStorage.removeItem(PRACTICE_NOTE_KEY); setGoal(""); setNotes(""); setStatus("Practice note cleared."); }}>Clear note</Button>
        <p role="status" className="text-sm text-muted">{status}</p>
      </div>
    </section>
  );
}
