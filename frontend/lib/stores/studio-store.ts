import { createStore } from "zustand/vanilla";
import { FACTORY_PRESETS, normalizeStudioPatch, type StudioPatch } from "@/lib/studio/patch";
import { constrainToDevice, type StudioDevice } from "@/lib/studio/devices";

export type StudioView = "amp" | "cab" | "fx";
export type Slot = "A" | "B";

export type StudioState = {
  /** The patch everything renders and plays: the active compare slot. */
  patch: StudioPatch;
  slots: Record<Slot, StudioPatch | null>;
  active: Slot;
  /** What's stored on the server (or the starting point); `dirty` compares against it. */
  saved: StudioPatch;
  device: StudioDevice | null;
  past: StudioPatch[];
  future: StudioPatch[];
  /** The inactive slot's undo history, restored when switching back. */
  parked: { past: StudioPatch[]; future: StudioPatch[] };
  view: StudioView;
  /** The pedal open in the editor (view "fx"). */
  selectedFx: string | null;
  lastEdit: { key: string; at: number } | null;
  /** Goes up when the patch becomes another sound (a preset, the other compare side) rather than an edit of this one. */
  sound: number;
  edit: (key: string, change: (p: StudioPatch) => StudioPatch) => void;
  /** `factory`: the factory preset it is, if it's one. */
  load: (patch: StudioPatch, factory?: string) => void;
  undo: () => void;
  redo: () => void;
  reset: () => void;
  markSaved: (patch: StudioPatch) => void;
  setView: (v: StudioView) => void;
  selectFx: (id: string | null) => void;
  switchSlot: (s: Slot) => void;
  copyToOther: () => void;
  /** Puts a patch into a compare slot (e.g. an old version into B) without touching the other side's history. */
  loadInto: (slot: Slot, patch: StudioPatch) => void;
};

export type StudioStore = ReturnType<typeof createStudioStore>;

const HISTORY = 100;
// Edits to the same control within this window are one undo step (a knob drag, a held arrow key).
const COALESCE_MS = 700;

export const isDirty = (s: Pick<StudioState, "patch" | "saved">) => JSON.stringify(s.patch) !== JSON.stringify(s.saved);

const factorySounds = new Set(FACTORY_PRESETS.map((f) => JSON.stringify(normalizeStudioPatch(f.patch))));
/** Whether leaving would lose something the player made. A factory sound they only picked can always be picked again. */
export function hasUnsavedWork(s: Pick<StudioState, "patch" | "saved" | "slots" | "active">) {
  const made = (p: StudioPatch | null) => !!p && isDirty({ patch: p, saved: s.saved }) && !factorySounds.has(JSON.stringify(p));
  // Picking a factory sound in one compare slot mustn't hide edits waiting in the other.
  return made(s.patch) || (isDirty(s) && made(s.slots[s.active === "A" ? "B" : "A"]));
}

// Kept with each patch rather than as "the last one picked", so undo, the compare sides and imported files all show the right name.
const factoryIds = new WeakMap<StudioPatch, string>();
/** The factory preset a patch began as, edits and all; "" if it didn't. */
export const factoryOf = (p: StudioPatch) => factoryIds.get(p) ?? "";

export function createStudioStore(initial: StudioPatch, device: StudioDevice | null = null, now = () => Date.now()) {
  // Starting points and loaded presets may come from older saves: always hold a valid patch.
  const fit = (p: StudioPatch) => { const n = normalizeStudioPatch(p); return device ? constrainToDevice(n, device) : n; };
  const start = fit(initial);
  return createStore<StudioState>()((set, get) => {
    // Every change to the active patch goes through here, so slots and history never disagree.
    const commit = (next: StudioPatch, key: string | null, factory = key ? factoryOf(get().patch) : "") => {
      const s = get();
      if (JSON.stringify(next) === JSON.stringify(s.patch)) return;
      if (factory) factoryIds.set(next, factory);
      const t = now();
      const coalesce = key !== null && s.lastEdit?.key === key && t - s.lastEdit.at < COALESCE_MS;
      set({
        patch: next,
        slots: { ...s.slots, [s.active]: next },
        past: coalesce ? s.past : [...s.past, s.patch].slice(-HISTORY),
        future: [],
        lastEdit: key ? { key, at: t } : null,
        sound: key ? s.sound : s.sound + 1,
      });
    };
    return {
      patch: start,
      slots: { A: start, B: null },
      active: "A",
      saved: start,
      device,
      past: [],
      future: [],
      parked: { past: [], future: [] },
      view: "amp",
      selectedFx: null,
      lastEdit: null,
      sound: 0,
      edit: (key, change) => commit(fit(change(structuredClone(get().patch))), key),
      load: (patch, factory) => commit(fit(patch), null, factory),
      undo: () => {
        const s = get();
        const prev = s.past.at(-1);
        if (!prev) return;
        set({ patch: prev, slots: { ...s.slots, [s.active]: prev }, past: s.past.slice(0, -1), future: [s.patch, ...s.future], lastEdit: null });
      },
      redo: () => {
        const s = get();
        const next = s.future[0];
        if (!next) return;
        set({ patch: next, slots: { ...s.slots, [s.active]: next }, past: [...s.past, s.patch], future: s.future.slice(1), lastEdit: null });
      },
      reset: () => commit(get().saved, null),
      markSaved: (patch) => { factoryIds.delete(patch); set({ saved: patch }); },
      // Opening the effects view without a pedal picks the first one.
      setView: (view) => set((s) => ({ view, selectedFx: view === "fx" && !s.patch.effects.some((e) => e.id === s.selectedFx) ? (s.patch.effects[0]?.id ?? null) : s.selectedFx })),
      selectFx: (id) => set({ view: "fx", selectedFx: id }),
      // B starts as a copy of A the first time it's opened. Each slot keeps its own undo history.
      switchSlot: (slot) => {
        const s = get();
        if (slot === s.active) return;
        const target = s.slots[slot] ?? s.patch;
        set({ active: slot, patch: target, slots: { ...s.slots, [slot]: target }, past: s.parked.past, future: s.parked.future, parked: { past: s.past, future: s.future }, lastEdit: null, sound: s.sound + 1 });
      },
      loadInto: (slot, patch) => {
        const s = get();
        if (slot === s.active) return commit(fit(patch), null);
        set({ slots: { ...s.slots, [slot]: fit(patch) } });
      },
      copyToOther: () => {
        const s = get();
        set({ slots: { ...s.slots, [s.active === "A" ? "B" : "A"]: s.patch } });
      },
    };
  });
}
