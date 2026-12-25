"use client";

import { useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import Icon from "@/components/icons/Icon";
import { SETS, WORLDS, inkOn } from "@/components/rig/worlds";
import { useFxEdit, useStudio, useStudioStore } from "@/components/studio/context";
import { AmpSwatch, CabFace } from "@/components/studio/hardware";
import { useKeepInView } from "@/components/studio/useRig";
import { AMP_DESIGNS, CAB_DESIGNS, EFFECT_DESIGNS, MAX_EFFECTS, RIG_SLOT, arrangeEffects, chainOrder, nudgeEffect, type Effect } from "@/lib/studio/patch";

/** The whole signal chain on its lead, guitar to output. Drag a pedal, or use the arrow keys, to rearrange it. */
export default function Chain({ onAdd }: { onAdd: () => void }) {
  const store = useStudioStore();
  const effects = useStudio((s) => s.patch.effects);
  const device = useStudio((s) => s.device);
  const view = useStudio((s) => s.view);
  const selectedFx = useStudio((s) => s.selectedFx);
  const model = useStudio((s) => s.patch.amp.model);
  const cab = useStudio((s) => s.patch.cab);
  const fxEdit = useFxEdit();
  const order = chainOrder(effects);
  const tiles = useRef(new Map<string, HTMLElement>());
  const handles = useRef(new Map<string, HTMLButtonElement>());
  const [drag, setDrag] = useState<{ id: string; x0: number; dx: number; centers: [string, number][]; target: number } | null>(null);
  const [announce, setAnnounce] = useState("");
  const row = useRef<HTMLDivElement>(null);
  useKeepInView(row, view + selectedFx);
  const { edit, selectFx, setView } = store.getState();
  const canArrange = !device;
  const byId = new Map(effects.map((e) => [e.id, e]));

  const where = (list: Effect[], id: string) => {
    const e = list.find((x) => x.id === id);
    if (!e) return "";
    const side = list.filter((x) => x.placement === e.placement);
    return `${EFFECT_DESIGNS[e.type].name}: ${e.placement === "pre" ? "before the amp" : "after the cabinet"}, ${side.indexOf(e) + 1} of ${side.length}.`;
  };
  function begin(id: string, e: ReactPointerEvent<HTMLButtonElement>) {
    if (e.button > 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const centers = order.map((oid): [string, number] => {
      const r = tiles.current.get(oid)?.getBoundingClientRect();
      return [oid, r ? r.left + r.width / 2 : 0];
    });
    setDrag({ id, x0: e.clientX, dx: 0, centers, target: order.indexOf(id) });
  }
  /** Where the held pedal would land with the pointer at this position. */
  function dropAt(clientX: number) {
    if (!drag) return null;
    const dx = clientX - drag.x0;
    const self = (drag.centers.find(([i]) => i === drag.id)?.[1] ?? 0) + dx;
    return { ...drag, dx, target: drag.centers.filter(([i, c]) => i !== drag.id && c < self).length };
  }
  function move(e: ReactPointerEvent) {
    const at = dropAt(e.clientX);
    if (at && (at.dx !== drag?.dx || at.target !== drag.target)) setDrag(at);
  }
  function end(e: ReactPointerEvent) {
    // From the release point itself: a fast flick can end before the last move has rendered.
    const at = dropAt(e.clientX);
    if (!at) return;
    const next = order.filter((i) => i !== at.id);
    next.splice(at.target, 0, at.id);
    if (next.join() !== order.join()) {
      edit("fx.order", (p) => ({ ...p, effects: arrangeEffects(p.effects, next) }));
      setAnnounce(where(arrangeEffects(effects, next), at.id));
    }
    setDrag(null);
  }
  function onHandleKey(id: string, e: ReactKeyboardEvent) {
    const step = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = nudgeEffect(effects, id, step);
    edit("fx.order", (p) => ({ ...p, effects: nudgeEffect(p.effects, id, step) }));
    setAnnounce(where(next, id));
    requestAnimationFrame(() => handles.current.get(id)?.focus());
  }

  const others = drag ? order.filter((i) => i !== drag.id) : order;
  const marker = (i: number) => drag && drag.target === i && <span aria-hidden className="st-drop" />;
  const tileRef = (id: string) => (el: HTMLElement | null) => void (el ? tiles.current.set(id, el) : tiles.current.delete(id));
  const amp = device ? device.name : AMP_DESIGNS[model].name;

  return (
    <section aria-labelledby="chain-h" className="st-chain">
      <h2 id="chain-h" className="sr-only">Signal chain, {effects.length} pedal{effects.length === 1 ? "" : "s"}</h2>
      <div ref={row} className="scrollbar-none overflow-x-auto px-4 sm:px-6" onPointerMove={move} onPointerUp={end} onPointerCancel={() => setDrag(null)}>
        <ol>
          <li aria-hidden className="st-end">Guitar</li>
          {order.map((id) => {
            const k = others.indexOf(id);
            if (id === RIG_SLOT) {
              return (
                <li key={id} ref={tileRef(id)}>
                  {marker(k)}
                  <button type="button" onClick={() => setView("amp")} aria-pressed={view === "amp"} aria-label={`Amp: ${amp}`} className="st-card" style={{ "--paint": WORLDS[model], "--ink": "#fff" } as CSSProperties}>
                    <AmpSwatch model={model} /><span>{amp}</span>
                  </button>
                  <button type="button" onClick={() => setView("cab")} aria-pressed={view === "cab"} aria-label={`Cabinet: ${CAB_DESIGNS[cab.model].name}${cab.on ? "" : " (bypassed)"}`} data-off={!cab.on || undefined} className="st-card" style={{ "--paint": SETS[3], "--ink": "#fff" } as CSSProperties}>
                    <CabFace model={cab.model} width={34} /><span>{CAB_DESIGNS[cab.model].name}</span>
                  </button>
                </li>
              );
            }
            const e = byId.get(id);
            if (!e) return null;
            const d = EFFECT_DESIGNS[e.type];
            const dragging = drag?.id === id;
            return (
              <li key={id} ref={tileRef(id)} style={dragging ? { transform: `translateX(${drag.dx}px)`, zIndex: 20 } : undefined}>
                {!dragging && marker(k)}
                <div className="st-card st-pedal" data-off={!e.on || undefined} data-open={(view === "fx" && selectedFx === id) || undefined} data-held={dragging || undefined} style={{ "--paint": d.color, "--ink": inkOn(d.color) } as CSSProperties}>
                  {canArrange && (
                    <button
                      ref={(el) => void (el ? handles.current.set(id, el) : handles.current.delete(id))}
                      type="button"
                      aria-label={`Move ${d.name}`}
                      aria-describedby="chain-help"
                      onPointerDown={(ev) => begin(id, ev)}
                      onKeyDown={(ev) => onHandleKey(id, ev)}
                      title="Drag to reorder"
                      className="st-handle tap-clean"
                    >
                      <span aria-hidden />
                    </button>
                  )}
                  <button type="button" onClick={() => selectFx(id)} aria-pressed={view === "fx" && selectedFx === id} aria-label={`Edit ${d.name} (${d.kind}${e.on ? "" : ", bypassed"})`} className="st-open">{d.name}</button>
                  <button type="button" role="switch" aria-checked={e.on} aria-label={`${d.name} ${e.on ? "on" : "bypassed"}`} onClick={() => fxEdit(id, "on", (x) => ({ ...x, on: !x.on }))} className="st-stomp tap-clean"><span aria-hidden /></button>
                </div>
              </li>
            );
          })}
          <li className="st-tail">{marker(others.length)}<button type="button" className="st-add" onClick={onAdd} disabled={effects.length >= MAX_EFFECTS}><Icon name="plus" size={16} /> Add pedal</button></li>
          <li aria-hidden className="st-end">Out</li>
        </ol>
      </div>
      <p id="chain-help" className="sr-only">Arrow left and right move the pedal along the chain; moving past the amp changes whether it runs before the amp or after the cabinet.</p>
      <p aria-live="polite" className="sr-only">{announce}</p>
    </section>
  );
}
