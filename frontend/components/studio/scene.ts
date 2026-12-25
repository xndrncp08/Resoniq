import * as THREE from "three";
import { buildMics, buildStack, free } from "@/components/rig/cabs";
import { HEAD, buildCable, buildHead, buildPedal, cableGeometry, createShared, type Grip } from "@/components/rig/parts";
import { ROOMS, breathe, cardFalloff, clamp, disposeScene, ease, frame, keyLight, studio, v3, type Framed, type Shot } from "@/components/rig/stage";
import { glow } from "@/components/rig/textures";
import type { StudioView } from "@/lib/stores/studio-store";
import type { AmpModelId, StudioPatch } from "@/lib/studio/patch";

/**
 * The Studio's rig: the amp on its cabinet with every pedal in the chain on
 * the floor in front, wired in order. It only draws, and says where each
 * control is on screen; the page puts a real slider or switch there, so mouse,
 * finger, keyboard and screen reader all work the same knob.
 */

export type StudioLook = {
  view: StudioView;
  /** The pedal being worked on. */
  fx: string | null;
  playing: boolean;
  /** A loaded impulse response stands in for the speaker and mic, so there's nothing to see in front of the cabinet. */
  impulse: boolean;
};

export type StudioRigOptions = {
  canvas: HTMLCanvasElement;
  host: HTMLElement;
  patch: StudioPatch;
  look: StudioLook;
  /** Cut between shots instead of moving. */
  reduced: boolean;
  /** Output level now, 0–1. */
  level: () => number;
  /** A control's centre and radius, in pixels from the host's top left. */
  place: (key: string, x: number, y: number, r: number) => void;
  onLost: () => void;
};

export type StudioRig = {
  update: (patch: StudioPatch, look: StudioLook) => void;
  setVisible: (v: boolean) => void;
  dispose: () => void;
};

type Pedal = ReturnType<typeof buildPedal> & { id: string; x: number; to: number; y: number; on: number; press: number };

const LEVELS = 128;
const BACK = -3.4;
const FRONT = 1.7;
const GAP = 0.74;

export async function createStudioRig({ canvas, host, patch: first, look: firstLook, reduced, level: readLevel, place, onLost }: StudioRigOptions): Promise<StudioRig> {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 120);

  const m = createShared();
  const shared = new Set<THREE.Material>(Object.values(m));
  const glowMap = glow();
  const levels = new Uint8Array(LEVELS);
  const levelMap = new THREE.DataTexture(levels, LEVELS, 1, THREE.RedFormat);
  levelMap.minFilter = levelMap.magFilter = THREE.LinearFilter;

  await breathe();
  const head = buildHead(m, glowMap, true);
  for (const l of head.lamps) { l.position.z += BACK; scene.add(l); }
  await breathe();
  const stack = buildStack(m);
  stack.group.position.z = BACK;
  const mics = buildMics(m);
  mics.group.rotation.y = 0.1;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), new THREE.ShadowMaterial({ opacity: 0.34 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(head.group, stack.group, mics.group, floor);

  await breathe();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const falloff = cardFalloff();
  const rooms = {} as Record<StudioView, THREE.WebGLRenderTarget>;
  for (const [view, room] of [["amp", ROOMS.amp], ["cab", ROOMS.speaker], ["fx", ROOMS.pedals]] as const) { rooms[view] = studio(pmrem, falloff, ...room); await breathe(); }
  falloff.dispose();
  pmrem.dispose();
  const key = keyLight();
  scene.add(key, key.target);

  // ── State ──
  let patch = first, look = firstLook;
  let dressed: AmpModelId = first.amp.model;
  let swap = 1, headY = 0, open = 0, micOut = 1;
  const micAt = v3(0, 0, 0), micTo = v3(0, 0, 0);
  const board = new Map<string, Pedal>();
  const cables: THREE.Mesh<THREE.BufferGeometry, THREE.Material>[] = [];
  let wiring = "";

  // ── The board ──
  function arrange(instant: boolean) {
    const { effects } = patch;
    for (const [id, p] of board) if (!effects.some((e) => e.id === id && e.type === p.type)) { free(p.group, shared); p.group.removeFromParent(); board.delete(id); }
    for (const e of effects) {
      if (board.has(e.id)) continue;
      const p: Pedal = { ...buildPedal(m, e.type, glowMap), id: e.id, x: 0, to: 0, y: instant || reduced ? 0 : 1.1, on: e.on ? 1 : 0, press: 0 };
      board.set(e.id, p);
      scene.add(p.group);
    }
    // Left to right in signal order, with room between the ones before the amp and the ones after it.
    const row = effects.map((e) => board.get(e.id)!);
    const post = effects.findIndex((e) => e.placement !== "pre");
    let x = 0;
    row.forEach((p, i) => { x += i === post && i > 0 ? 1.1 : i ? GAP : 0; p.to = x + p.halfWidth; x += p.halfWidth * 2; });
    for (const p of row) {
      p.to -= x / 2;
      if (instant || reduced || p.y > 0) p.x = p.to;
      p.turn(effects.find((e) => e.id === p.id)!.params);
      p.group.rotation.y = Math.sin(p.id.length * 7 + p.halfWidth * 40) * 0.03;
    }
  }

  /** Guitar → pedals → amp; mic → pedals → desk. */
  function wire() {
    const { effects } = patch;
    const at = (id: string, side: 1 | -1, out = 0, y = 0.2, z = 0) => { const p = board.get(id)!; return v3(p.x + side * (p.halfWidth + 0.15 + out), y, FRONT - 0.1 + z); };
    const pre = effects.filter((e) => e.placement === "pre").map((e) => e.id), post = effects.filter((e) => e.placement !== "pre").map((e) => e.id);
    const input = v3(head.input.x, headY + head.input.y, BACK + head.input.z);
    const runs: THREE.Vector3[][] = [];
    const between = (a: string, b: string) => { const mid = at(a, 1).lerp(at(b, -1), 0.5); runs.push([at(a, 1), at(a, 1, 0.08), mid.add(v3(0, -0.1, 0.13)), at(b, -1, 0.08), at(b, -1)]); };
    const up = (from: THREE.Vector3[]) => [...from, v3(-4.2, 0.06, BACK + 3.4), v3(-4.35, 0.5, BACK + 2.2), v3(-4.2, headY * 0.62, BACK + 1.9), v3(-3.7, headY - 0.3, BACK + 1.85), input.clone().add(v3(0, -0.25, 0.42)), input];
    if (pre.length) {
      runs.push([v3(-16, 0.06, FRONT + 2.4), v3(at(pre[0], -1).x - 3, 0.06, FRONT + 1.1), at(pre[0], -1, 0.5, 0.12), at(pre[0], -1)]);
      pre.slice(1).forEach((id, i) => between(pre[i], id));
      const last = pre[pre.length - 1];
      runs.push(up([at(last, 1), at(last, 1, 0.22, 0.13), at(last, 1, 0.3, 0.06, -0.7), v3(at(last, 1).x - 0.6, 0.06, FRONT - 1.6)]));
    } else runs.push(up([v3(-16, 0.06, FRONT + 1.4), v3(-9, 0.06, FRONT + 0.4), v3(-6, 0.06, FRONT - 0.6)]));
    const side = v3(stack.plan.w / 2 + 0.7, 0.06, BACK + 1);
    if (post.length) {
      runs.push([side, side.clone().add(v3(0.3, 0, 1.4)), v3(at(post[0], -1).x + 0.35, 0.06, FRONT - 1.5), at(post[0], -1, 0.34, 0.1), at(post[0], -1)]);
      post.slice(1).forEach((id, i) => between(post[i], id));
      const last = post[post.length - 1];
      runs.push([at(last, 1), at(last, 1, 0.5, 0.12), v3(at(last, 1).x + 3, 0.06, FRONT + 1.1), v3(16, 0.06, FRONT + 2.4)]);
    } else runs.push([side, side.clone().add(v3(3, 0, 1)), v3(16, 0.06, FRONT)]);
    const step = 1 / (runs.length + 1);
    while (cables.length > runs.length) { const c = cables.pop()!; c.geometry.dispose(); c.material.dispose(); c.removeFromParent(); }
    runs.forEach((points, i) => {
      const smooth = points[0].distanceTo(points[points.length - 1]) < 1 ? 36 : 160;
      if (!cables[i]) { cables[i] = buildCable(points, levelMap, i, smooth, step) as (typeof cables)[number]; scene.add(cables[i]); return; }
      cables[i].geometry.dispose();
      cables[i].geometry = cableGeometry(points, smooth);
      cables[i].material.userData.uOrder.value = i;
      cables[i].material.userData.uStep.value = step;
    });
  }

  // ── Camera ──
  let width = 1, height = 1, ratio = Math.min(devicePixelRatio, 2);
  let shot: Framed | null = null;
  const now = { pos: v3(0, 0, 0), look: v3(0, 0, 0), fov: 30, place: [0, 0] as [number, number], reach: 8 };

  function aim(): Framed {
    const small = width < 760, aspect = width / height;
    const shots: Record<StudioView, () => Shot> = {
      amp: () => ({ at: v3(0, headY + HEAD.h * 0.47, BACK + HEAD.d / 2), from: v3(-0.07, 0.12, 1), w: small ? 7.3 : 7.9, h: small ? 3.9 : 4.15, fov: 24, place: [0, small ? -0.24 : -0.31] }),
      cab: () => {
        const s = stack.miked;
        return { at: v3(s.x, s.y, BACK + s.z), from: v3(-0.34, 0.1, 1), w: small ? 4.3 : 5.4, h: 3.5, fov: 26, place: small ? [0.06, 0] : [0.4, -0.02] };
      },
      fx: () => {
        const p = board.get(look.fx ?? "") ?? [...board.values()][0];
        return { at: v3(p?.to ?? 0, 0.32, FRONT), from: v3(0.03, 1.9, 1), w: small ? Math.max(2, (p?.halfWidth ?? 0.4) * 2 + 1) : 3.4, h: small ? 1.9 : 2.05, fov: 24, place: [0, small ? -0.16 : -0.2] };
      },
    };
    return frame(shots[look.view](), aspect);
  }
  function resize() {
    width = Math.max(1, host.clientWidth);
    height = Math.max(1, host.clientHeight);
    // No more than about three million pixels, whatever the screen.
    renderer.setPixelRatio(Math.min(ratio, Math.sqrt(3.2e6 / (width * height))));
    renderer.setSize(width, height, false);
    shot = null;
    forced = true;
    wake();
  }

  // ── Where the controls are ──
  const eye = v3(0, 0, 0), right = v3(0, 0, 0);
  let forced = true;
  const said = new Map<string, string>();
  function say(k: string, at: THREE.Object3D | THREE.Vector3, r: number) {
    if (at instanceof THREE.Vector3) eye.copy(at); else at.getWorldPosition(eye);
    right.setFromMatrixColumn(camera.matrixWorld, 0).multiplyScalar(r).add(eye).project(camera);
    eye.project(camera);
    const x = (eye.x * 0.5 + 0.5) * width, y = (0.5 - eye.y * 0.5) * height, size = Math.hypot((right.x - eye.x) * width, (right.y - eye.y) * height) / 2;
    const text = `${x.toFixed(1)},${y.toFixed(1)},${size.toFixed(1)}`;
    if (!forced && said.get(k) === text) return;
    said.set(k, text);
    place(k, x, y, size);
  }
  function sayAll() {
    scene.updateMatrixWorld();
    if (look.view === "amp") for (const g of head.grips()) say(`amp.${g.key}`, g.at, g.r);
    else if (look.view === "cab") {
      const capsule = v3(micTo.x, micTo.y, micTo.z + 0.1);
      say("mic", capsule, 0.3);
      // One step of mic position, so the mic stays under the hand moving it.
      say("mic.step", capsule, 0.112 * stack.miked.size);
    } else for (const p of board.values()) {
      say(`pedal.${p.id}`, p.group, p.halfWidth);
      if (p.id === look.fx) p.grips.forEach((g: Grip) => say(`fx.${p.id}.${g.key}`, g.at, g.r));
    }
    forced = false;
  }

  // ── Changes ──
  function dress(model: AmpModelId) {
    dressed = model;
    head.dress(model);
    stack.dress(model);
    head.turn(patch.amp);
    forced = true;
  }
  function apply(instant: boolean) {
    stack.build(patch.cab.model, patch.cab.speaker);
    const s = stack.miked;
    micTo.set(s.x + 0.02 + patch.cab.micPosition * 0.112 * s.size, s.y - 0.02, BACK + s.z + 0.32 + patch.cab.micDistance * 0.14);
    mics.use(patch.cab.mic, micTo.y);
    arrange(instant);
    if (dressed === patch.amp.model) head.turn(patch.amp);
    shot = null;
    forced = true;
  }

  // ── Loop ──
  let raf = 0, last = 0, visible = true, dead = false, warm = false;
  let level = 0, heat = 0.05, phase = 0, quiet = LEVELS, slow = 0, travelling = true;

  function wake() {
    if (dead || !warm || !visible || raf) return;
    last = performance.now();
    raf = requestAnimationFrame(tick);
  }

  function tick(time: number) {
    raf = 0;
    const real = (time - last) / 1000;
    const dt = Math.min(0.05, Math.max(0.001, real));
    last = time;
    let moving = false;
    const follow = (rate: number) => (reduced ? 1 : 1 - Math.exp(-rate * dt));
    /** Eases a number to where it's going, and keeps the loop running until it's there. */
    const go = (from: number, to: number, rate: number, close = 0.001) => { if (Math.abs(to - from) < close) return to; moving = true; return from + (to - from) * follow(rate); };

    const l = clamp(readLevel(), 0, 1);
    level += (l - level) * (1 - Math.exp(-(l > level ? 40 : 9) * dt));
    if (level > 0.002) { moving = true; quiet = 0; } else if (quiet < LEVELS) { quiet++; moving = true; }
    if (quiet < LEVELS || levels[LEVELS - 1]) {
      levels.copyWithin(1, 0);
      levels[0] = quiet > 0 ? 0 : 255 * Math.min(1, level * 1.4);
      levelMap.needsUpdate = true;
    }

    // Valves idle warm once the power's on, and glow with gain and how hard you're hitting them.
    heat = go(heat, look.playing ? 0.12 + patch.amp.gain * 0.045 + level * 0.55 : 0.02, 4, 0.004);
    head.heat(heat, look.playing ? 1 : 0.12);
    if (head.flick((k) => (k === "power" ? look.playing : patch.amp[k as "bright"]), follow(24))) moving = true;
    phase += dt * Math.PI * 2 * 9;
    stack.push(reduced ? 0 : Math.sin(phase) * level * 0.075);

    if (swap < 1) {
      swap = Math.min(1, swap + dt / 0.62);
      if (swap >= 0.5 && dressed !== patch.amp.model) dress(patch.amp.model);
      moving = true;
    }
    const before = headY;
    headY = go(headY, stack.plan.h + 0.11, 11, 0.002);
    head.group.rotation.y = swap < 1 ? ease(swap) * Math.PI * 2 : 0;
    head.group.position.set(0, headY + (swap < 1 ? Math.sin(swap * Math.PI) * 0.3 : 0), BACK);
    for (const lamp of head.lamps) lamp.position.y = headY + 1.75;

    let shuffled = "";
    for (const e of patch.effects) {
      const p = board.get(e.id)!;
      p.x = go(p.x, p.to, 14, 0.002);
      p.y = go(p.y, 0, 13, 0.002);
      p.on = go(p.on, e.on ? 1 : 0, 26, 0.01);
      if (p.press > 0.01) { p.press *= Math.exp(-14 * dt); moving = true; }
      p.group.position.set(p.x, p.y, FRONT);
      p.set(p.on, p.press);
      shuffled += `${p.x.toFixed(3)};`;
    }
    const wired = `${patch.effects.map((e) => e.id + e.placement).join()}|${shuffled}|${headY.toFixed(2)}`;
    if (wired !== wiring) { wiring = wired; wire(); }

    const bare = look.view === "cab" && patch.cab.on && !look.impulse;
    open = go(open, bare ? 1 : 0, 9);
    stack.open(open);
    micOut = go(micOut, bare ? 0 : 1, 8);
    mics.group.visible = micOut < 0.98;
    if (micAt.lengthSq() === 0) micAt.copy(micTo);
    if (micAt.distanceToSquared(micTo) > 1e-6) { micAt.lerp(micTo, follow(22)); moving = true; }
    mics.group.position.set(micAt.x, micAt.y, micAt.z + micOut * 5);

    if (!shot || before !== headY) shot = aim();
    const f = follow(travelling ? 6.5 : 30);
    const off = now.pos.distanceTo(shot.pos) + now.look.distanceTo(shot.look) + Math.abs(now.fov - shot.fov) + Math.hypot(now.place[0] - shot.place[0], now.place[1] - shot.place[1]);
    if (off > 0.002) moving = true; else travelling = false;
    const near = off <= 0.002 ? 1 : f;
    now.pos.lerp(shot.pos, near);
    now.look.lerp(shot.look, near);
    now.fov += (shot.fov - now.fov) * near;
    now.reach += (shot.reach - now.reach) * near;
    for (const i of [0, 1]) now.place[i] += (shot.place[i] - now.place[i]) * near;
    camera.position.copy(now.pos);
    camera.fov = now.fov;
    camera.aspect = width / height;
    camera.lookAt(now.look);
    camera.setViewOffset(width, height, (-now.place[0] * width) / 2, (now.place[1] * height) / 2, width, height);
    camera.updateMatrixWorld();
    key.target.position.copy(now.look);
    key.position.copy(now.look).add(v3(-0.55, 1, 0.42).multiplyScalar(now.reach * 1.6 + 2));
    const c = key.shadow.camera, half = now.reach * 0.85;
    c.left = c.bottom = -half; c.right = c.top = half; c.near = 0.1; c.far = now.reach * 5 + 8;
    c.updateProjectionMatrix();
    scene.environment = rooms[look.view].texture;

    renderer.render(scene, camera);
    sayAll();

    // Struggling for a second straight: draw fewer pixels rather than fewer frames.
    if (moving && real < 0.25) {
      slow = real > 0.024 ? slow + 1 : Math.max(0, slow - 2);
      if (slow > 45 && ratio > 1) { ratio = Math.max(1, ratio * 0.75); slow = 0; resize(); }
    }
    if (moving && visible) raf = requestAnimationFrame(tick);
  }

  const lost = (e: Event) => { e.preventDefault(); onLost(); };
  canvas.addEventListener("webglcontextlost", lost);
  const observer = new ResizeObserver(resize);

  await breathe();
  dress(first.amp.model);
  apply(true);
  headY = stack.plan.h + 0.11;
  resize();
  // Arrives on the whole rig, where the landing page leaves off, and walks in to the amp.
  const wide = frame({ at: v3(0.4, 3.2, -1.4), from: v3(-0.12, 0.3, 1), w: width < 760 ? 13 : 19, h: 10.5, fov: 26, place: [0, 0] }, width / height);
  const start = reduced ? aim() : wide;
  now.pos.copy(start.pos); now.look.copy(start.look); now.fov = start.fov; now.reach = start.reach; now.place = [...start.place];
  await breathe();
  // Compile everything and draw it once out of sight, so nothing hitches on the first move.
  for (const o of [...scene.children]) { renderer.compile(o, camera, scene); await breathe(); }
  await renderer.compileAsync(scene, camera);
  stack.open(0);
  const culled: THREE.Object3D[] = [];
  scene.traverse((o) => { if (o.frustumCulled) { o.frustumCulled = false; culled.push(o); } });
  renderer.render(scene, camera);
  for (const o of culled) o.frustumCulled = true;
  warm = true;
  last = performance.now();
  tick(last);
  observer.observe(host);

  return {
    update(p, next) {
      const old = patch, before = look;
      patch = p;
      look = next;
      if (p.amp.model !== old.amp.model) {
        if (reduced) dress(p.amp.model);
        else if (swap >= 0.5) swap = swap >= 1 ? 0 : 1 - swap;
      }
      for (const e of p.effects) { const was = old.effects.find((x) => x.id === e.id), b = board.get(e.id); if (was && b && was.on !== e.on) b.press = 1; }
      if (next.view !== before.view || next.fx !== before.fx) travelling = true;
      if (next.view !== before.view) said.clear();
      apply(false);
      wake();
    },
    setVisible(v) { visible = v; if (v) wake(); else { cancelAnimationFrame(raf); raf = 0; } },
    dispose() {
      if (dead) return;
      dead = true;
      cancelAnimationFrame(raf);
      observer.disconnect();
      canvas.removeEventListener("webglcontextlost", lost);
      disposeScene(scene, [glowMap, levelMap]);
      Object.values(rooms).forEach((r) => r.dispose());
      key.shadow.dispose();
      renderer.dispose();
    },
  };
}
