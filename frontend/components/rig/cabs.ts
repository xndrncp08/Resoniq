import * as THREE from "three";
import { AMP_LOOKS } from "@/components/studio/looks";
import { CAB_DESIGNS, type AmpModelId, type CabModelId, type MicId, type SpeakerId } from "@/lib/studio/patch";
import { BAFFLE, CAB, SPEAKER, box, buildMic, buildSpeaker, cornerCaps, covering, cyl, grilleMaterial, mesh, roundedRect, shellGeometry, type Shared } from "@/components/rig/parts";

/** The Studio's cabinets and mics. */

const { PI } = Math;

/** Outside size, and where the speakers go. The Satchel is the landing page's cabinet, speaker off to one side. */
const PLANS: Record<CabModelId, { w: number; h: number; d: number; at: [number, number][] }> = {
  "4x12-closed": { w: 7.6, h: 7.5, d: 3.6, at: [[1.75, 5.4], [-1.75, 5.4], [1.75, 2.05], [-1.75, 2.05]] },
  "2x12-closed": { w: 7.4, h: 5.1, d: 3.2, at: [[1.75, 2.55], [-1.75, 2.55]] },
  "2x12-open": { w: 7.0, h: 4.7, d: 2.7, at: [[1.66, 2.35], [-1.66, 2.35]] },
  "4x10-open": { w: 6.8, h: 6.5, d: 2.7, at: [[1.45, 4.62], [-1.45, 4.62], [1.45, 1.88], [-1.45, 1.88]] },
  "1x12-open": { ...CAB, at: [[SPEAKER.x, SPEAKER.y]] },
  "1x10-open": { w: 6.8, h: 3.9, d: 2.5, at: [[0, 1.95]] },
};

export function buildStack(m: Shared) {
  const group = new THREE.Group();
  const cover = covering(), weave = grilleMaterial();
  const paint = new THREE.MeshStandardMaterial({ color: BAFFLE, roughness: 0.75 });
  let model: CabModelId | null = null;
  let parts: { box: THREE.Group; grille: THREE.Mesh; corners: THREE.Mesh; speakers: ReturnType<typeof buildSpeaker>[] } | null = null;
  let amp: AmpModelId = "halcyon";
  const keep = new Set<THREE.Material>([cover.material, weave.material, paint, ...Object.values(m)]);

  return {
    group,
    get plan() { return PLANS[model!]; },
    /** The speaker with the mic on it: its centre, how far forward it sits, and its size against a 12. */
    get miked() { const p = PLANS[model!]; return { x: p.at[0][0], y: p.at[0][1], z: p.d / 2 - 0.3, size: CAB_DESIGNS[model!].size / 12 }; },
    build(next: CabModelId, speaker: SpeakerId) {
      if (next !== model) {
        model = next;
        if (parts) free(parts.box, keep);
        parts?.box.removeFromParent();
        const { w, h, d, at } = PLANS[next];
        const size = CAB_DESIGNS[next].size / 12;
        const whole = new THREE.Group();
        const inset = 0.28;
        whole.add(mesh(shellGeometry(w, h, d, [[-w / 2 + inset, inset, w - inset * 2, h - inset * 2]]), cover.material));
        const board = roundedRect(new THREE.Shape(), -w / 2 + 0.2, 0.2, w - 0.4, h - 0.4, 0.05) as THREE.Shape;
        for (const [x, y] of at) board.holes.push(new THREE.Path().absarc(x, y, (SPEAKER.r - 0.08) * size, 0, PI * 2));
        whole.add(mesh(new THREE.ShapeGeometry(board, 64), paint, 0, 0, d / 2 - 0.3));
        // The dark inside of the box, behind the board.
        whole.add(mesh(new THREE.PlaneGeometry(w - 0.4, h - 0.4), m.rubber, 0, h / 2, d / 2 - 1.3));
        const grille = mesh(new THREE.PlaneGeometry(w - inset * 2 + 0.04, h - inset * 2 + 0.04), weave.material, 0, h / 2, d / 2 - 0.09);
        const corners = cornerCaps({ w, h, d }, m.chrome);
        corners.visible = !!AMP_LOOKS[amp].corners;
        const speakers = at.map(([x, y]) => { const s = buildSpeaker(m); s.group.position.set(x, y, d / 2 - 0.3); s.group.scale.setScalar(size); whole.add(s.group); return s; });
        for (const s of [-1, 1]) whole.add(mesh(box(0.06, 0.7, 1.4, 0.03), m.rubber, s * (w / 2 + 0.005), h * 0.62, 0));
        whole.add(grille, corners);
        group.add(whole);
        parts = { box: whole, grille, corners, speakers };
      }
      for (const s of parts!.speakers) s.look(speaker);
    },
    dress(next: AmpModelId) {
      amp = next;
      cover.dress(next);
      weave.dress(next);
      if (parts) parts.corners.visible = !!AMP_LOOKS[next].corners;
    },
    /** 1 takes the front off to show the speakers. */
    open(v: number) {
      weave.material.opacity = 1 - v;
      parts!.grille.visible = v < 0.99;
      parts!.grille.castShadow = v < 0.3;
    },
    push(v: number) { for (const s of parts!.speakers) s.push(v); },
    dispose() { free(group, new Set(Object.values(m))); },
  };
}
export type Stack = ReturnType<typeof buildStack>;

/** Frees a part's own geometry, materials and textures, leaving what's shared. */
export function free(root: THREE.Object3D, keep: Set<THREE.Material>) {
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh || o instanceof THREE.Sprite)) return;
    if (o instanceof THREE.Mesh) o.geometry.dispose();
    for (const mat of [o.material].flat() as THREE.Material[]) {
      if (keep.has(mat)) continue;
      if ("map" in mat && mat.map instanceof THREE.Texture && !("isSpriteMaterial" in mat)) mat.map.dispose();
      mat.dispose();
    }
  });
}

/** The three mics, on one stand. Only one is out at a time; its capsule is at the origin, facing −z. */
export function buildMics(m: Shared) {
  const group = new THREE.Group();
  const dynamic = buildMic(m);
  const mesh3 = new THREE.MeshStandardMaterial({ color: "#8e949b", metalness: 1, roughness: 0.55 });
  const part = (g: THREE.Group, geometry: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0) => { const o = mesh(geometry, material, x, y, z); g.add(o); return o; };
  const upright = () => {
    const g = new THREE.Group();
    const pole = part(g, cyl(0.05, 0.05, 1, 18), m.chrome, 0, 0, 0.62);
    part(g, box(0.16, 0.16, 0.62, 0.05), m.rubber, 0, -0.95, 0.36);
    return { group: g, height(y: number) { const h = Math.max(0.1, y - 0.7); pole.scale.y = h; pole.position.y = -0.95 - h / 2; } };
  };

  // A ribbon: a long slotted capsule over a slim body, taken from the side.
  const ribbon = upright();
  const brass = new THREE.MeshPhysicalMaterial({ color: "#c7a565", metalness: 1, roughness: 0.3, clearcoat: 0.4 });
  part(ribbon.group, cyl(0.2, 0.2, 0.92, 36), m.rubber, 0, 0.02, 0.2);
  for (let i = 0; i < 9; i++) part(ribbon.group, cyl(0.215, 0.215, 0.045, 36), brass, 0, -0.36 + i * 0.095, 0.2);
  part(ribbon.group, new THREE.SphereGeometry(0.215, 32, 12, 0, PI * 2, 0, PI / 2).scale(1, 0.55, 1), brass, 0, 0.45, 0.2);
  part(ribbon.group, cyl(0.215, 0.15, 0.62, 36), brass, 0, -0.72, 0.2);

  // A condenser: a big mesh head on a heavy barrel, also side-on.
  const condenser = upright();
  part(condenser.group, cyl(0.29, 0.29, 0.62, 40), mesh3, 0, 0.02, 0.3);
  part(condenser.group, new THREE.SphereGeometry(0.29, 36, 14, 0, PI * 2, 0, PI / 2).scale(1, 0.42, 1), mesh3, 0, 0.33, 0.3);
  for (const y of [-0.29, 0.02, 0.32]) part(condenser.group, cyl(0.3, 0.3, 0.035, 40), m.chrome, 0, y, 0.3);
  for (let i = 0; i < 10; i++) { const a = (i / 10) * PI * 2; part(condenser.group, cyl(0.009, 0.009, 0.6, 6), m.chrome, Math.cos(a) * 0.292, 0.02, 0.3 + Math.sin(a) * 0.292); }
  part(condenser.group, cyl(0.29, 0.26, 0.85, 40), m.nickel, 0, -0.73, 0.3);

  const all: Record<MicId, { group: THREE.Group; height: (y: number) => void }> = { dynamic, ribbon, condenser };
  for (const mic of Object.values(all)) group.add(mic.group);
  return {
    group,
    /** Swaps in a mic, `y` off the floor. */
    use(id: MicId, y: number) {
      for (const [k, mic] of Object.entries(all)) { mic.group.visible = k === id; mic.height(k === "dynamic" ? y - 0.3 : y); }
    },
  };
}
