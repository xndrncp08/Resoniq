import * as THREE from "three";
import type { AmpKnob, AmpModelId, EffectType, StudioPatch } from "@/lib/studio/patch";
import { MODES, StringMotion } from "@/lib/studio/strings";
import { BOARD, CAB, HEAD, SCALE, SPEAKER, TOP, buildCab, buildCable, buildGuitar, buildHead, buildMic, buildPedal, createShared, stringZ } from "@/components/landing/rig/parts";
import { draw, glow } from "@/components/landing/rig/textures";

/**
 * The landing page's one 3D scene: a guitar, a row of pedals and an amp on a
 * seamless set, joined by a lead. Scrolling moves the camera along the signal
 * path; the canvas is transparent, so the page's own colour is the backdrop.
 * It draws only while something moves.
 */

export type RigOptions = {
  canvas: HTMLCanvasElement;
  /** What the canvas fills. */
  stage: HTMLElement;
  /** Where pointer events are read; its own controls are left alone. */
  hands: HTMLElement;
  patch: StudioPatch;
  /** Cut between shots, and barely move the strings. */
  reduced: boolean;
  /** `tapped` is false when the pointer only passed over the string. */
  onPluck: (string: number, velocity: number, tapped: boolean) => void;
  onPedal: (type: EffectType) => void;
  onKnob: (key: AmpKnob, value: number) => void;
  onMic: (position: number) => void;
  /** The shape of the strings while they ring (all six, summed), then null once they stop. */
  onRing: (shape: Float32Array | null) => void;
  /** Output level now, 0–1. */
  level: () => number;
  /** The browser took the graphics context away. */
  onLost: () => void;
};

export type Rig = {
  /** Where the camera is along the signal path: 0 strings, 1 pedals, 2 amp, 3 speaker, 4 the whole rig. */
  travel: (u: number) => void;
  setPatch: (p: StudioPatch) => void;
  pluck: (string: number, velocity: number) => void;
  setVisible: (v: boolean) => void;
  dispose: () => void;
};

// ── Shots ──────────────────────────────────────────────────────────────

/** A framing: what it looks at, from which side, how much of it fits, and where on screen it sits (−1…1). */
type Shot = { at: THREE.Vector3; from: THREE.Vector3; w: number; h: number; fov: number; place: [number, number] };
type Framed = { pos: THREE.Vector3; look: THREE.Vector3; fov: number; place: [number, number]; reach: number };

const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const STACK = v3(-0.2, 0, -5);
const PEDALS = v3(-3.7, 0, 1.9);
const GUITAR = { at: v3(1.6, 0, 2.9), turn: 0.5 };
/** Key of each shot along the path; whole numbers are the stops. */
const KEYS = [0, 0.32, 0.66, 1, 1.5, 2, 2.5, 3, 3.45, 4];

/** `tall` is a phone or tablet held upright; `short` a phone on its side, where the words need the left half to themselves. */
function shots(tall: boolean, short: boolean, guitar: THREE.Object3D): Shot[] {
  // The first shots are set up on the guitar itself, wherever it lies.
  const on = (x: number, y: number, z: number) => guitar.localToWorld(v3(x, y, z));
  const facing = (x: number, y: number, z: number) => v3(x, y, z).transformDirection(guitar.matrixWorld);
  const head = STACK.clone().add(v3(0, CAB.h + 0.1 + HEAD.h / 2, HEAD.d / 2 + 0.3));
  const cone = STACK.clone().add(v3(SPEAKER.x, SPEAKER.y, SPEAKER.z));
  return [
    tall
      ? { at: on(0.5, TOP, 0), from: facing(1.8, 1, 0.12), w: 1, h: 1.5, fov: 34, place: [0, -0.37] }
      : { at: on(1.02, TOP, 0), from: facing(-0.16, 1, 0.5), w: 1.95, h: 1.2, fov: 30, place: [0.14, -0.5] },
    { at: on(-0.7, TOP, 0.9), from: facing(-0.1, 1, 0.75), w: tall ? 3 : 5.4, h: 3.2, fov: 32, place: [0, 0] },
    { at: v3(-1.6, 0.2, 2.8), from: v3(0.25, 0.62, 1), w: tall ? 4 : 6.4, h: 3.4, fov: 34, place: [0, 0] },
    { at: PEDALS.clone().add(v3(0, 0.3, 0)), from: v3(0.1, tall ? 5 : 2.1, 1), w: tall ? 5.4 : short ? 11.5 : 7.3, h: 3.4, fov: 26, place: short ? [0.42, -0.1] : [0, tall ? -0.1 : -0.42] },
    { at: v3(-1.6, 2.4, -1.8), from: v3(0.1, 0.5, 1), w: tall ? 6 : 9, h: 6, fov: 30, place: [0, 0] },
    { at: head, from: v3(-0.16, 0.05, 1), w: tall ? 7.2 : short ? 14 : 9, h: 4.6, fov: 24, place: short ? [0.44, 0.1] : [0, tall ? -0.02 : -0.14] },
    { at: STACK.clone().add(v3(0.4, 4, 1.4)), from: v3(0.1, 0.02, 1), w: tall ? 6 : 8, h: 5, fov: 26, place: [0, 0] },
    { at: cone, from: tall ? v3(0.1, 0.06, 1) : v3(-0.3, 0.1, 1), w: tall ? 4 : 5.2, h: 3.3, fov: 26, place: tall ? [0, -0.3] : [0.44, 0] },
    { at: STACK.clone().add(v3(1.5, 3, 3)), from: v3(0.5, 0.26, 1), w: tall ? 9 : 14, h: 8, fov: 28, place: [0, 0] },
    { at: v3(0.6, 2.7, -1.6), from: v3(-0.12, 0.34, 1), w: tall ? 14.8 : short ? 25 : 19.4, h: tall ? 12 : 11, fov: 26, place: tall ? [0, -0.07] : short ? [0.46, -0.06] : [0.36, -0.1] },
  ];
}

function frame(s: Shot, aspect: number): Framed {
  const t = Math.tan((s.fov * Math.PI) / 360);
  const dist = Math.max(s.w / (2 * t * aspect), s.h / (2 * t));
  return { pos: s.at.clone().addScaledVector(s.from.clone().normalize(), dist), look: s.at, fov: s.fov, place: s.place, reach: Math.max(s.w, s.h) };
}

// ── Light ──────────────────────────────────────────────────────────────

/** A light card in the room: size, how far round it hangs (degrees up from the horizon, and round from behind the set), power, colour. */
type Card = [w: number, h: number, up: number, round: number, power: number, color?: string];

/** A photo studio to reflect: soft light cards in a room the colour of the set. */
function studio(pmrem: THREE.PMREMGenerator, falloff: THREE.Texture, wall: string, lift: number, cards: Card[]) {
  const s = new THREE.Scene();
  const owned: { dispose(): void }[] = [];
  const add = (g: THREE.BufferGeometry, m: THREE.MeshBasicMaterial) => { owned.push(g, m); const o = new THREE.Mesh(g, m); s.add(o); return o; };
  const room = add(new THREE.SphereGeometry(20, 32, 16), new THREE.MeshBasicMaterial({ color: wall, side: THREE.BackSide }));
  room.material.color.multiplyScalar(lift);
  for (const [w, h, up, round, power, color = "#fff7ec"] of cards) {
    const card = add(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color, map: falloff, side: THREE.DoubleSide, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    card.material.color.multiplyScalar(power);
    const e = (up * Math.PI) / 180, r = (round * Math.PI) / 180;
    card.position.set(Math.sin(r) * Math.cos(e) * 10, Math.sin(e) * 10, -Math.cos(r) * Math.cos(e) * 10);
    card.lookAt(0, 0, 0);
  }
  const rt = pmrem.fromScene(s, 0.008);
  owned.forEach((o) => o.dispose());
  return rt;
}

/** A card's soft edges: bright through the middle, gone at the rim. */
const cardFalloff = () => draw(128, 128, (g) => {
  const px = g.createImageData(128, 128);
  for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
    const edge = (n: number) => { const t = Math.min(1, (1 - Math.abs(n / 63.5 - 1)) * 2.2); return t * t * (3 - 2 * t); };
    const v = 255 * edge(x) * edge(y), i = (y * 128 + x) * 4;
    px.data[i] = px.data[i + 1] = px.data[i + 2] = v;
    px.data[i + 3] = 255;
  }
  g.putImageData(px, 0, 0);
}, { data: true });

const ease = (t: number) => t * t * (3 - 2 * t);
const clamp = THREE.MathUtils.clamp;
const LEVELS = 128;
/** How far a string follows the pointer before it slips off (half the gap to the next one). */
const SLIP = 0.05;

/** Lets the page answer input between slices of setup. */
const breathe = () => new Promise<void>((r) => setTimeout(r));

/** Resolves once every material is compiled and the first frame is on the canvas. */
export async function createRig({ canvas, stage: host, hands, patch: first, reduced, ...events }: RigOptions): Promise<Rig> {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 120);

  // The rig.
  const m = createShared();
  const glowMap = glow();
  const levels = new Uint8Array(LEVELS);
  const levelMap = new THREE.DataTexture(levels, LEVELS, 1, THREE.RedFormat);
  levelMap.minFilter = levelMap.magFilter = THREE.LinearFilter;

  await breathe();
  const strings = Array.from({ length: 6 }, (_, i) => new StringMotion(5.4 + i * 0.5, 0.85 + i * 0.16));
  const guitar = buildGuitar(m, strings.map((s) => s.shape));
  guitar.group.position.copy(GUITAR.at);
  guitar.group.rotation.y = GUITAR.turn;
  await breathe();
  const board: (ReturnType<typeof buildPedal> & { on: number; press: number })[] = [];
  for (const [i, type] of BOARD.entries()) {
    const p = buildPedal(m, type, glowMap);
    // Right to left, the way a signal crosses a pedalboard.
    p.group.position.copy(PEDALS).add(v3((1.5 - i) * 1.4, 0, [0, 0.1, -0.04, 0.07][i]));
    p.group.rotation.y = [-0.05, 0.03, -0.02, 0.06][i];
    board.push({ ...p, on: 0, press: 0 });
    await breathe();
  }
  const head = buildHead(m, glowMap);
  head.group.position.copy(STACK).add(v3(0, CAB.h + 0.11, 0));
  await breathe();
  const cab = buildCab(m);
  cab.group.position.copy(STACK);
  cab.air.uLevel.value = levelMap;
  await breathe();
  const mic = buildMic(m);
  scene.add(guitar.group, ...board.map((p) => p.group), head.group, cab.group, mic.group);
  scene.updateMatrixWorld(true);
  for (const l of head.lamps) { l.position.applyMatrix4(head.group.matrixWorld); scene.add(l); }

  await breathe();
  // The lead: guitar → pedals → amp, lying on the floor between them.
  const lead = guitar.lead.getWorldPosition(v3(0, 0, 0));
  const out = v3(0, 0, 0).setFromMatrixColumn(guitar.lead.matrixWorld, 1).normalize();
  const jack = (i: number, side: 1 | -1) => board[i].group.localToWorld(v3(side * 0.54, 0.2, -0.1));
  const away = (i: number, side: 1 | -1, d: number, y = 0.12, z = 0) => board[i].group.localToWorld(v3(side * (0.54 + d), y, -0.1 + z));
  const input = head.group.localToWorld(head.input.clone());
  const cables = [
    buildCable([lead, lead.clone().addScaledVector(out, 0.3), v3(lead.x - 0.3, 0.06, lead.z + 1.3), v3(-0.5, 0.06, 4.6), v3(-0.35, 0.06, 3.3), v3(-0.6, 0.06, 2.3), away(0, 1, 0.35), jack(0, 1)], levelMap, 0, 320),
    ...[0, 1, 2].map((i) => buildCable([jack(i, -1), away(i, -1, 0.05, 0.19), away(i, -1, 0.15, 0.1, 0.07), away(i + 1, 1, 0.05, 0.19), jack(i + 1, 1)], levelMap, 1, 40)),
    buildCable([jack(3, -1), away(3, -1, 0.5), v3(-7.9, 0.06, 1.1), v3(-7.2, 0.06, -0.9), v3(-4.6, 0.06, -1.9), v3(-3.95, 0.5, -2.8), v3(-3.8, 3.2, -3.1), v3(-3.5, 5, -3.05), input.clone().add(v3(0, -0.25, 0.42)), input], levelMap, 2, 320),
  ];
  scene.add(...cables);

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), new THREE.ShadowMaterial({ opacity: 0.34 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  await breathe();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const falloff = cardFalloff();
  const sets: [wall: string, lift: number, cards: Card[]][] = [
    ["#7d2a1a", 0.22, [[26, 0.9, 65, -7, 6.5], [26, 0.35, 57, -7, 3], [12, 4, 88, 180, 1.4], [3, 12, 20, 90, 2.2], [3, 10, 25, -100, 0.9, "#ffd9b8"]]],
    ["#8d7a4c", 0.5, [[20, 2, 84, 180, 5], [20, 1.2, 40, 0, 4], [3, 10, 25, 80, 6], [3, 10, 25, -80, 5]]],
    ["#54443e", 0.5, [[14, 4, 72, 180, 6], [2.4, 12, 20, 110, 8], [1.6, 12, 15, -120, 7, "#cfe8ff"], [14, 1.4, 30, 180, 4]]],
    ["#4a5590", 0.5, [[14, 4, 60, 180, 5], [2.4, 12, 15, 120, 7], [1.6, 12, 15, -130, 8]]],
    ["#5b5048", 0.3, [[24, 1, 62, 0, 6], [14, 3, 84, 180, 3], [2.4, 14, 18, 100, 8], [2, 14, 18, -100, 8, "#bfe6ff"], [16, 2, 28, 180, 3]]],
  ];
  const rooms: THREE.WebGLRenderTarget[] = [];
  for (const set of sets) { rooms.push(studio(pmrem, falloff, ...set)); await breathe(); }
  falloff.dispose();
  pmrem.dispose();
  scene.environment = rooms[0].texture;

  const key = new THREE.DirectionalLight("#fff1e0", 2.6);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.radius = 5;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.006;
  scene.add(key, key.target);

  // ── Camera ──
  let path: Framed[] = [];
  let posCurve: THREE.CatmullRomCurve3, lookCurve: THREE.CatmullRomCurve3;
  let width = 1, height = 1, ratio = Math.min(devicePixelRatio, 2);
  const look = v3(0, 0, 0);
  let target = 0, u = 0, lift = 0;

  function resize() {
    width = Math.max(1, host.clientWidth);
    height = Math.max(1, host.clientHeight);
    // No more than about three million pixels, whatever the screen.
    renderer.setPixelRatio(Math.min(ratio, Math.sqrt(3.2e6 / (width * height))));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    path = shots(camera.aspect < 0.95, camera.aspect >= 0.95 && height <= 540, guitar.group).map((s) => frame(s, camera.aspect));
    posCurve = new THREE.CatmullRomCurve3(path.map((p) => p.pos), false, "centripetal");
    lookCurve = new THREE.CatmullRomCurve3(path.map((p) => p.look), false, "centripetal");
    wake();
  }

  function aim() {
    let i = KEYS.findIndex((k, n) => n < KEYS.length - 1 && u <= KEYS[n + 1]);
    if (i < 0) i = KEYS.length - 2;
    const t = clamp((u - KEYS[i]) / (KEYS[i + 1] - KEYS[i]), 0, 1);
    const along = (i + t) / (KEYS.length - 1);
    posCurve.getPoint(along, camera.position);
    lookCurve.getPoint(along, look);
    const a = path[i], b = path[i + 1], e = ease(t), mix = (x: number, y: number) => x + (y - x) * e;
    camera.fov = mix(a.fov, b.fov);
    camera.lookAt(look);
    camera.setViewOffset(width, height, (-mix(a.place[0], b.place[0]) * width) / 2, (mix(a.place[1], b.place[1]) * height) / 2, width, height);
    camera.updateMatrixWorld();

    const reach = mix(a.reach, b.reach);
    key.target.position.copy(look);
    // From the left; on a tall screen the first shot looks from the other side, and would catch it square in the lacquer.
    key.position.copy(look).add(v3(camera.aspect < 0.95 ? 0.5 : -0.55, 1, 0.42).multiplyScalar(reach * 1.6 + 2));
    const c = key.shadow.camera, half = reach * 0.85;
    c.left = c.bottom = -half; c.right = c.top = half; c.near = 0.1; c.far = reach * 5 + 8;
    c.updateProjectionMatrix();

    scene.environment = rooms[Math.round(clamp(u, 0, 4))].texture;
    scene.environmentIntensity = 1;
    guitar.group.visible = u < 1.45 || u > 3.1;
    const pedalsSeen = u > 0.25 && (u < 1.95 || u > 3.1);
    for (const p of board) p.group.visible = pedalsSeen;
    head.group.visible = cab.group.visible = u > 0.5;
    // Up close, the lead is out of shot but its shadow isn't.
    cables[4].visible = u < 2.4 || u > 3.4;
    mic.group.visible = u > 2.35 && u < 3.7;
    const open = ease(clamp((u - 2.35) / 0.5, 0, 1)) - ease(clamp((u - 3.15) / 0.5, 0, 1));
    cab.open(open);
    // The head is flown out of the way with it.
    lift = Math.max(0, open - 0.45) * 9;
    cab.air.uFade.value = ease(clamp((u - 2.6) / 0.35, 0, 1)) * (1 - ease(clamp((u - 3.1) / 0.3, 0, 1)));
  }

  // ── Patch ──
  let patch = first;
  let dressed: AmpModelId | null = null;
  let swap = 1;
  const micAt = v3(0, 0, 0), micTo = v3(0, 0, 0);

  function dress(model: AmpModelId) {
    dressed = model;
    head.dress(model);
    cab.dress(model);
    head.turn(patch.amp);
  }
  function setPatch(p: StudioPatch) {
    if (dressed && p.amp.model !== patch.amp.model) {
      if (reduced) { patch = p; dress(p.amp.model); } else if (swap >= 0.5) swap = swap >= 1 ? 0 : 1 - swap;
    }
    patch = p;
    if (!dressed) dress(p.amp.model);
    else if (dressed === p.amp.model) head.turn(p.amp);
    for (const b of board) { const fx = p.effects.find((e) => e.type === b.type); if (fx) b.turn(fx.params); }
    // Mic: from the dust cap to the edge of the cone, and from the cloth back.
    micTo.copy(STACK).add(v3(SPEAKER.x + 0.02 + p.cab.micPosition * 0.112, SPEAKER.y - 0.02, SPEAKER.z + 0.32 + p.cab.micDistance * 0.14));
    wake();
  }

  // ── Loop ──
  let raf = 0, last = 0, visible = true, dead = false, warm = false;
  const ring = new Float32Array(MODES);
  let level = 0, heat = 0.2, phase = 0, quiet = 0, slow = 0;

  function wake() {
    if (dead || !warm || !visible || raf) return;
    last = performance.now();
    raf = requestAnimationFrame(tick);
  }

  function tick(now: number) {
    raf = 0;
    const real = (now - last) / 1000;
    const dt = Math.min(0.05, Math.max(0.001, real));
    last = now;
    let moving = false;
    const follow = (rate: number) => 1 - Math.exp(-rate * dt);

    const du = target - u;
    if (Math.abs(du) > 0.0002) { u = reduced ? target : u + du * follow(9); moving = true; } else u = target;

    let ringing = false;
    for (const s of strings) ringing = s.update(dt) || ringing;
    if (ringing) {
      for (let n = 0; n < MODES; n++) ring[n] = strings.reduce((sum, s) => sum + s.shape[n], 0) / 2.5;
      moving = true;
    }
    events.onRing(ringing ? ring : null);

    const l = clamp(events.level(), 0, 1);
    level += (l - level) * follow(l > level ? 40 : 9);
    if (level > 0.002) { moving = true; quiet = 0; } else quiet++;
    // Keep going until the last ripple has left the picture.
    if (quiet < LEVELS) moving = true;
    levels.copyWithin(1, 0);
    levels[0] = quiet > 0 ? 0 : 255 * Math.min(1, level * 1.4);
    levelMap.needsUpdate = true;

    const warmth = 0.12 + patch.amp.gain * 0.045 + level * 0.55;
    if (Math.abs(warmth - heat) > 0.003) { heat += (warmth - heat) * follow(warmth > heat ? 14 : 3.5); moving = true; }
    head.heat(heat, level > 0.002 ? 1 : 0.35);
    phase += dt * Math.PI * 2 * 9;
    cab.push(reduced ? 0 : Math.sin(phase) * level * 0.075);

    for (const b of board) {
      const on = patch.effects.some((e) => e.type === b.type && e.on) ? 1 : 0;
      if (Math.abs(on - b.on) > 0.01 || b.press > 0.01) { b.on += (on - b.on) * follow(26); b.press *= Math.exp(-14 * dt); moving = true; }
      b.set(b.on, b.press);
    }

    if (swap < 1) {
      swap = Math.min(1, swap + dt / 0.72);
      if (swap >= 0.5 && dressed !== patch.amp.model) dress(patch.amp.model);
      head.group.rotation.y = ease(swap) * Math.PI * 2;
      moving = true;
    } else head.group.rotation.y = 0;

    if (micAt.lengthSq() === 0) micAt.copy(micTo);
    if (micAt.distanceToSquared(micTo) > 1e-6) { micAt.lerp(micTo, follow(16)); moving = true; }
    mic.group.position.copy(micAt);
    mic.group.rotation.y = 0.1;
    mic.height(micAt.y - 0.3);

    aim();
    head.group.position.y = STACK.y + CAB.h + 0.11 + lift + (swap < 1 ? Math.sin(swap * Math.PI) * 0.35 : 0);
    renderer.render(scene, camera);

    // Struggling for a second straight: draw fewer pixels rather than fewer frames.
    if (moving && real < 0.25) {
      slow = real > 0.024 ? slow + 1 : Math.max(0, slow - 2);
      if (slow > 45 && ratio > 1) { ratio = Math.max(1, ratio * 0.75); slow = 0; resize(); }
    }
    if (moving && visible) raf = requestAnimationFrame(tick);
  }

  // ── Hands ──
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const plane = new THREE.Plane();
  const hit = v3(0, 0, 0);
  let lastZ: number | null = null, lastAt = 0;
  let drag: { kind: "knob"; key: AmpKnob; value: number } | { kind: "mic" } | null = null;
  /** What's pressed, and whether it means anything yet: a finger might be about to scroll, so it has to lift, or go sideways, first. */
  let press: { x: number; y: number; live: boolean } | null = null;

  const cast = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), camera);
  };
  const stop = () => (Math.abs(target - Math.round(target)) < 0.3 ? Math.round(target) : -1);
  const overControl = (e: Event) => (e.target as Element).closest?.("a, button, input, label, [role=radio], [data-solid]");

  /** Where the pointer is on the plane of the strings, in the guitar's own space. */
  function onStrings(e: PointerEvent) {
    cast(e);
    plane.setFromNormalAndCoplanarPoint(hit.set(0, 1, 0), v3(0, TOP + 0.15, 0));
    if (!ray.ray.intersectPlane(plane, hit)) return null;
    const p = guitar.group.worldToLocal(hit.clone());
    return p.x > 0.02 && p.x < SCALE ? p : null;
  }
  function letGo(i: number, velocity: number, tapped = false) {
    strings[i].release();
    events.onPluck(i, clamp(velocity, 0.25, 1), tapped);
    wake();
  }
  function strum(e: PointerEvent) {
    const p = onStrings(e);
    if (!p) { for (const s of strings) if (s.held) s.release(); lastZ = null; return; }
    const now = performance.now();
    if (lastZ !== null) {
      const speed = Math.abs(p.z - lastZ) / Math.max(8, now - lastAt) * 1000;
      const order = p.z > lastZ ? [0, 1, 2, 3, 4, 5] : [5, 4, 3, 2, 1, 0];
      for (const i of order) {
        const sz = stringZ(i), s = strings[i];
        const crossed = (lastZ - sz) * (p.z - sz) <= 0 && lastZ !== p.z;
        if (!s.held && !crossed) continue;
        const depth = p.z - sz;
        s.hold(p.x / SCALE, clamp(depth, -SLIP, SLIP) * (reduced ? 0.3 : 1));
        if (Math.abs(depth) >= SLIP) letGo(i, 0.35 + speed * 0.12, e.pointerType !== "mouse");
        wake();
      }
    }
    lastZ = p.z;
    lastAt = now;
  }
  const find = (e: PointerEvent, objects: THREE.Object3D[], key: string) => {
    cast(e);
    return ray.intersectObjects(objects, true).find((h) => h.object.userData[key])?.object.userData[key];
  };

  /** A press on a string or a pedal. */
  function tap(e: PointerEvent) {
    const at = stop();
    if (at === 0) {
      const p = onStrings(e);
      if (!p) return;
      const i = [0, 1, 2, 3, 4, 5].reduce((a, b) => (Math.abs(stringZ(b) - p.z) < Math.abs(stringZ(a) - p.z) ? b : a));
      if (Math.abs(stringZ(i) - p.z) < SLIP) { strings[i].hold(p.x / SCALE, SLIP * 0.8 * (reduced ? 0.3 : 1)); letGo(i, 0.7, true); }
      lastZ = p.z;
      lastAt = performance.now();
    } else if (at === 1) {
      const type = find(e, board.map((b) => b.group), "pedal") as EffectType | undefined;
      if (!type) return;
      board.find((b) => b.type === type)!.press = 1;
      events.onPedal(type);
      wake();
    }
  }
  function down(e: PointerEvent) {
    if (overControl(e) || e.button !== 0) return;
    press = { x: e.clientX, y: e.clientY, live: e.pointerType === "mouse" };
    const at = stop();
    if (at === 2) {
      const knob = find(e, [head.group], "knob") as AmpKnob | undefined;
      if (knob) drag = { kind: "knob", key: knob, value: patch.amp[knob] };
    } else if (at === 3 && find(e, [mic.group], "mic")) drag = { kind: "mic" };
    else if (press.live) tap(e);
    if (drag && press.live) { e.preventDefault(); hands.setPointerCapture(e.pointerId); hands.style.cursor = "grabbing"; }
  }
  function move(e: PointerEvent) {
    if (press && !press.live) {
      const across = Math.abs(e.clientX - press.x);
      if (across < 8 || across < Math.abs(e.clientY - press.y)) return;
      press = { x: e.clientX, y: e.clientY, live: true };
    }
    // Up or to the right turns it up.
    if (press && drag?.kind === "knob") return events.onKnob(drag.key, clamp(Math.round((drag.value + (e.clientX - press.x + press.y - e.clientY) / 16) * 10) / 10, 0, 10));
    if (drag?.kind === "mic") {
      cast(e);
      plane.setFromNormalAndCoplanarPoint(hit.set(0, 0, 1), micTo);
      if (ray.ray.intersectPlane(plane, hit)) events.onMic(clamp(Math.round(((hit.x - STACK.x - SPEAKER.x - 0.02) / 0.112) * 10) / 10, 0, 10));
      return;
    }
    const at = stop();
    if (overControl(e)) { if (at === 0) release(); hands.style.cursor = ""; return; }
    if (at === 0) return strum(e);
    if (e.pointerType !== "mouse") return;
    const hot = at === 1 ? find(e, board.map((b) => b.group), "pedal") : at === 2 ? find(e, [head.group], "knob") : at === 3 ? find(e, [mic.group], "mic") : null;
    hands.style.cursor = hot ? (at === 1 ? "pointer" : "grab") : "";
  }
  function up(e: PointerEvent) {
    if (press && !press.live && Math.hypot(e.clientX - press.x, e.clientY - press.y) < 8) tap(e);
    release();
  }
  function release() {
    press = null;
    for (const s of strings) if (s.held) { s.release(); wake(); }
    lastZ = null;
    if (drag) hands.style.cursor = "";
    drag = null;
  }
  const lost = (e: Event) => { e.preventDefault(); events.onLost(); };
  const listen: [string, (e: never) => void][] = [["pointerdown", down], ["pointermove", move], ["pointerup", up], ["pointercancel", release], ["pointerleave", release]];
  for (const [name, fn] of listen) hands.addEventListener(name, fn as EventListener);
  canvas.addEventListener("webglcontextlost", lost);
  const observer = new ResizeObserver(resize);

  await breathe();
  setPatch(first);
  resize();
  aim();
  await breathe();
  // Compile every material and draw everything once out of sight, so nothing hitches on the way down the page.
  const all = [guitar.group, head.group, cab.group, mic.group, ...board.map((b) => b.group), ...cables];
  for (const o of all) { o.visible = true; renderer.compile(o, camera, scene); await breathe(); }
  await renderer.compileAsync(scene, camera);
  const culled: THREE.Object3D[] = [];
  scene.traverse((o) => { if (o.frustumCulled) { o.frustumCulled = false; culled.push(o); } });
  renderer.render(scene, camera);
  for (const o of culled) o.frustumCulled = true;
  warm = true;
  tick(performance.now());
  observer.observe(host);

  return {
    travel(next) { target = reduced ? Math.round(next) : next; wake(); },
    setPatch,
    pluck(i, velocity) { strings[i].hold(0.22, SLIP * (reduced ? 0.3 : 1)); letGo(i, velocity); },
    setVisible(v) { visible = v; if (v) wake(); else { cancelAnimationFrame(raf); raf = 0; } },
    dispose() {
      if (dead) return;
      dead = true;
      cancelAnimationFrame(raf);
      observer.disconnect();
      for (const [name, fn] of listen) hands.removeEventListener(name, fn as EventListener);
      canvas.removeEventListener("webglcontextlost", lost);
      const textures = new Set<THREE.Texture>([glowMap, levelMap]);
      scene.traverse((o) => {
        if (!(o instanceof THREE.Mesh || o instanceof THREE.Sprite)) return;
        o.geometry.dispose();
        for (const mat of [o.material].flat() as THREE.Material[]) {
          for (const v of Object.values(mat)) if (v instanceof THREE.Texture) textures.add(v);
          mat.dispose();
        }
      });
      textures.forEach((t) => t.dispose());
      rooms.forEach((r) => r.dispose());
      key.shadow.dispose();
      renderer.dispose();
    },
  };
}
