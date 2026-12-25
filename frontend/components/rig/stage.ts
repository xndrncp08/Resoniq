import * as THREE from "three";
import { draw } from "@/components/rig/textures";

/** What the landing page's scene and the Studio's share: how shots are framed, how the set is lit, and how it's struck. */

export const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export const ease = (t: number) => t * t * (3 - 2 * t);
export const clamp = THREE.MathUtils.clamp;
/** Lets the page answer input between slices of setup. */
export const breathe = () => new Promise<void>((r) => setTimeout(r));

/** Compiles every material and draws everything once out of sight, so nothing hitches on the first move. A few parts at a time: the first draw of a part is the slow one. */
export async function warmUp(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
  for (const o of [...scene.children]) { renderer.compile(o, camera, scene); await breathe(); }
  await renderer.compileAsync(scene, camera);
  const culled: THREE.Object3D[] = [], parts: THREE.Object3D[] = [];
  scene.traverse((o) => {
    if (o.frustumCulled) { o.frustumCulled = false; culled.push(o); }
    if ((o as THREE.Mesh).isMesh && o.visible) { o.visible = false; parts.push(o); }
  });
  for (let i = 0; i < parts.length; i += 12) {
    for (const o of parts.slice(i, i + 12)) o.visible = true;
    renderer.render(scene, camera);
    await breathe();
  }
  for (const o of culled) o.frustumCulled = true;
}

/** A framing: what it looks at, from which side, how much of it fits, and where on screen it sits (−1…1). */
export type Shot = { at: THREE.Vector3; from: THREE.Vector3; w: number; h: number; fov: number; place: [number, number] };
export type Framed = { pos: THREE.Vector3; look: THREE.Vector3; fov: number; place: [number, number]; reach: number };

export function frame(s: Shot, aspect: number): Framed {
  const t = Math.tan((s.fov * Math.PI) / 360);
  const dist = Math.max(s.w / (2 * t * aspect), s.h / (2 * t));
  return { pos: s.at.clone().addScaledVector(s.from.clone().normalize(), dist), look: s.at, fov: s.fov, place: s.place, reach: Math.max(s.w, s.h) };
}

// ── Light ──────────────────────────────────────────────────────────────

/** A light card in the room: size, how far round it hangs (degrees up from the horizon, and round from behind the set), power, colour. */
export type Card = [w: number, h: number, up: number, round: number, power: number, color?: string];

/** The light for each part of the rig, in signal order. */
export const ROOMS: Record<"strings" | "pedals" | "amp" | "speaker" | "rig", [wall: string, lift: number, cards: Card[]]> = {
  strings: ["#7d2a1a", 0.22, [[26, 0.9, 65, -7, 6.5], [26, 0.35, 57, -7, 3], [12, 4, 88, 180, 1.4], [3, 12, 20, 90, 2.2], [3, 10, 25, -100, 0.9, "#ffd9b8"]]],
  pedals: ["#8d7a4c", 0.5, [[20, 2, 84, 180, 5], [20, 1.2, 40, 0, 4], [3, 10, 25, 80, 6], [3, 10, 25, -80, 5]]],
  amp: ["#54443e", 0.5, [[14, 4, 72, 180, 6], [2.4, 12, 20, 110, 8], [1.6, 12, 15, -120, 7, "#cfe8ff"], [14, 1.4, 30, 180, 4]]],
  speaker: ["#4a5590", 0.5, [[14, 4, 60, 180, 5], [2.4, 12, 15, 120, 7], [1.6, 12, 15, -130, 8]]],
  rig: ["#5b5048", 0.3, [[24, 1, 62, 0, 6], [14, 3, 84, 180, 3], [2.4, 14, 18, 100, 8], [2, 14, 18, -100, 8, "#bfe6ff"], [16, 2, 28, 180, 3]]],
};

/** A photo studio to reflect: soft light cards in a room the colour of the set. */
export function studio(pmrem: THREE.PMREMGenerator, falloff: THREE.Texture, wall: string, lift: number, cards: Card[]) {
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
export const cardFalloff = () => draw(128, 128, (g) => {
  const px = g.createImageData(128, 128);
  for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
    const edge = (n: number) => { const t = Math.min(1, (1 - Math.abs(n / 63.5 - 1)) * 2.2); return t * t * (3 - 2 * t); };
    const v = 255 * edge(x) * edge(y), i = (y * 128 + x) * 4;
    px.data[i] = px.data[i + 1] = px.data[i + 2] = v;
    px.data[i + 3] = 255;
  }
  g.putImageData(px, 0, 0);
}, { data: true });

/** The one light that casts shadows. */
export function keyLight() {
  const key = new THREE.DirectionalLight("#fff1e0", 2.6);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.radius = 5;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.006;
  return key;
}

/** Frees one object's geometry, materials and textures, or a whole scene's. */
export function disposeScene(root: THREE.Object3D, extra: THREE.Texture[] = []) {
  const textures = new Set<THREE.Texture>(extra);
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh || o instanceof THREE.Sprite)) return;
    o.geometry.dispose();
    for (const mat of [o.material].flat() as THREE.Material[]) {
      for (const v of Object.values(mat)) if (v instanceof THREE.Texture) textures.add(v);
      mat.dispose();
    }
  });
  textures.forEach((t) => t.dispose());
}
