import * as THREE from "three";
import { mergeGeometries, toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { AMP_LOOKS, type KnobLook } from "@/components/studio/looks";
import { AMP_DESIGNS, EFFECT_DESIGNS, type AmpModelId, type EffectType, type SpeakerId } from "@/lib/studio/patch";
import { MODES } from "@/lib/studio/strings";
import * as tex from "@/components/rig/textures";

/**
 * The gear on the landing page and in the Studio, built in decimetres at real
 * proportions (a 648 mm scale guitar, 12-inch speakers, stompbox-sized
 * pedals). Geometry and surfaces are all made here; nothing is downloaded.
 */

export const LACQUER = "#cb2805";
export const SIGNAL = "#4fd3b8";
export const BAFFLE = "#2742cf";

const { PI } = Math;
const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export function mesh(geometry: THREE.BufferGeometry, material: THREE.Material | THREE.Material[], x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  return m;
}
export const box = (w: number, h: number, d: number, r = 0.03) => new RoundedBoxGeometry(w, h, d, 4, r);
export const cyl = (r1: number, r2: number, h: number, seg = 40) => new THREE.CylinderGeometry(r1, r2, h, seg);

function metal(color: string, roughness: number) {
  return new THREE.MeshStandardMaterial({ color, metalness: 1, roughness });
}
const sharedMaterials = () => ({
  chrome: metal("#f1f3f5", 0.07),
  nickel: metal("#d9d6cf", 0.24),
  brass: metal("#d9a94e", 0.28),
  steel: metal("#8b9096", 0.42),
  black: new THREE.MeshPhysicalMaterial({ color: "#101112", roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.25 }),
  rubber: new THREE.MeshStandardMaterial({ color: "#17181a", roughness: 0.85 }),
  cream: new THREE.MeshPhysicalMaterial({ color: "#f3e6c8", roughness: 0.4, clearcoat: 0.5 }),
});
export type Shared = ReturnType<typeof sharedMaterials>;
export const createShared = sharedMaterials;

/** Extrudes an outline with a rounded edge and mirror-flat faces (averaged normals would ripple the reflections). */
function slab(shape: THREE.Shape, depth: number, bevel: number, steps = 8) {
  const raw = new THREE.ExtrudeGeometry(shape, { depth: depth - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: steps, curveSegments: 24 });
  raw.translate(0, 0, bevel - depth / 2);
  const g = toCreasedNormals(raw, 0.6);
  raw.dispose();
  const p = g.attributes.position, n = g.attributes.normal;
  for (let i = 0; i < p.count; i += 3) {
    const z = p.getZ(i);
    if (Math.abs(Math.abs(z) - depth / 2) < 1e-5 && Math.abs(p.getZ(i + 1) - z) < 1e-6 && Math.abs(p.getZ(i + 2) - z) < 1e-6) for (let k = 0; k < 3; k++) n.setXYZ(i + k, 0, 0, Math.sign(z));
  }
  return g;
}
const outline = (points: [number, number][]) => new THREE.Shape(new THREE.SplineCurve([...points, points[0]].map(([x, y]) => new THREE.Vector2(x, y))).getPoints(180));

export function roundedRect(path: THREE.Path, x: number, y: number, w: number, h: number, r: number) {
  path.moveTo(x + r, y);
  path.lineTo(x + w - r, y); path.absarc(x + w - r, y + r, r, -PI / 2, 0);
  path.lineTo(x + w, y + h - r); path.absarc(x + w - r, y + h - r, r, 0, PI / 2);
  path.lineTo(x + r, y + h); path.absarc(x + r, y + h - r, r, PI / 2, PI);
  path.lineTo(x, y + r); path.absarc(x + r, y + r, r, PI, PI * 1.5);
  return path;
}

// ── Guitar ─────────────────────────────────────────────────────────────

export const SCALE = 6.48;
export const TOP = 0.45;
const STRING_Y = TOP + 0.15;
/** Across the strings, low E (nearest the player's face) to high E. */
export const stringZ = (i: number) => (i - 2.5) * 0.105;
const RADII = [0.0125, 0.0105, 0.0088, 0.0066, 0.0054, 0.0046];

/** Bends a mesh by six standing waves, in step with StringMotion. */
function vibrate(material: THREE.Material, shape: Float32Array) {
  material.onBeforeCompile = (s) => {
    s.uniforms.uShape = { value: shape };
    s.vertexShader = `uniform float uShape[${MODES}];\n` + s.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
      for (int n = 0; n < ${MODES}; n++) transformed.z += uShape[n] * sin(float(n + 1) * 3.14159265 * position.x / ${SCALE.toFixed(2)});`);
  };
  return material;
}

export function buildGuitar(m: Shared, shapes: Float32Array[]) {
  const g = new THREE.Group();
  const lacquer = new THREE.MeshPhysicalMaterial({ color: LACQUER, metalness: 0.42, roughness: 0.4, clearcoat: 1, clearcoatRoughness: 0.025, normalMap: tex.flakeNormals(), normalScale: new THREE.Vector2(0.32, 0.32) });
  lacquer.normalMap!.repeat.set(3.4, 3.4);
  const body = mesh(slab(outline([
    [-1.75, 0], [-1.6, 0.86], [-1.02, 1.48], [-0.3, 1.5], [0.32, 1.2], [0.85, 1.12], [1.45, 1.34], [2.1, 1.38], [2.42, 1.12], [2.3, 0.78], [1.98, 0.42],
    [1.9, 0], [1.98, -0.42], [2.42, -0.76], [2.86, -1.1], [2.66, -1.44], [2.0, -1.48], [1.2, -1.27], [0.55, -1.18], [-0.05, -1.34], [-0.62, -1.6], [-1.24, -1.42], [-1.64, -0.8],
  ]), TOP, 0.1), lacquer);
  body.rotation.x = -PI / 2;
  body.position.y = TOP / 2;
  g.add(body);

  // Pickups: chrome covers in cream rings, one row of screws each.
  const screw = cyl(0.03, 0.03, 0.02, 20);
  for (const x of [0.72, 1.62]) {
    g.add(mesh(box(0.5, 0.06, 0.94, 0.03), m.cream, x, TOP + 0.02, 0));
    g.add(mesh(box(0.37, 0.12, 0.7, 0.045), m.chrome, x, TOP + 0.05, 0));
    for (let i = 0; i < 6; i++) {
      g.add(mesh(screw, m.nickel, x + 0.09, TOP + 0.113, stringZ(i)));
      g.add(mesh(new THREE.BoxGeometry(0.05, 0.004, 0.009), m.rubber, x + 0.09, TOP + 0.124, stringZ(i)));
    }
  }

  // Bridge: a plate, six saddles, and the strings going down through the body behind them.
  g.add(mesh(box(0.5, 0.05, 0.8, 0.02), m.nickel, -0.12, TOP + 0.02, 0));
  for (let i = 0; i < 6; i++) {
    g.add(mesh(box(0.2, 0.09, 0.092, 0.025), m.chrome, -0.02, TOP + 0.09, stringZ(i)));
    const spring = mesh(cyl(0.022, 0.022, 0.18, 14), m.brass, -0.2, TOP + 0.09, stringZ(i));
    spring.rotation.z = PI / 2;
    g.add(spring);
  }

  // Controls: black skirts, copper pointers. The logo, three times.
  const copper = new THREE.MeshStandardMaterial({ color: "#ff8a3d", roughness: 0.35, emissive: "#ff5a10", emissiveIntensity: 0.25 });
  [[-0.42, 0.98], [-0.95, 0.72], [0.12, 1.02]].forEach(([x, z], i) => {
    const k = new THREE.Group();
    k.add(mesh(cyl(0.17, 0.19, 0.07), m.black, 0, 0.035, 0), mesh(cyl(0.125, 0.135, 0.16), m.black, 0, 0.14, 0), mesh(new THREE.BoxGeometry(0.15, 0.012, 0.026), copper, 0.06, 0.224, 0));
    k.position.set(x, TOP, z);
    k.rotation.y = 0.5 + i * 1.9;
    g.add(k);
  });

  // Neck, frets, inlays, headstock.
  const board = new THREE.MeshPhysicalMaterial({ map: tex.fretboardWood(), roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.4 });
  const maple = new THREE.MeshPhysicalMaterial({ color: "#c98a45", roughness: 0.45, clearcoat: 0.8, clearcoatRoughness: 0.15 });
  g.add(mesh(box(4.9, 0.18, 0.56, 0.08), maple, 4.15, TOP - 0.03, 0), mesh(box(4.88, 0.08, 0.58, 0.02), board, 4.1, TOP + 0.065, 0));
  const fretX = (n: number) => SCALE * 2 ** (-n / 12);
  for (let n = 1; n <= 22; n++) { const f = mesh(cyl(0.014, 0.014, 0.57, 10), m.nickel, fretX(n), TOP + 0.107, 0); f.rotation.x = PI / 2; g.add(f); }
  const pearl = new THREE.MeshPhysicalMaterial({ color: "#f4efe2", roughness: 0.2, clearcoat: 1, iridescence: 0.6 });
  for (const n of [3, 5, 7, 9, 12, 15, 17, 19, 21]) for (const z of n === 12 ? [-0.14, 0.14] : [0]) g.add(mesh(cyl(0.034, 0.034, 0.006, 20), pearl, (fretX(n) + fretX(n - 1)) / 2, TOP + 0.106, z));
  g.add(mesh(box(0.05, 0.13, 0.57, 0.015), m.cream, SCALE + 0.03, TOP + 0.08, 0));
  const head = mesh(slab(outline([[6.5, 0.27], [6.78, 0.5], [7.5, 0.52], [8.25, 0.36], [8.42, 0.02], [8.12, -0.3], [7.4, -0.42], [6.8, -0.42], [6.5, -0.27]]), 0.15, 0.04, 5), lacquer);
  head.rotation.x = -PI / 2;
  head.position.y = TOP - 0.06;
  g.add(head);
  for (let i = 0; i < 6; i++) {
    const side = i < 3 ? -1 : 1, x = 6.95 + (i < 3 ? i : 5 - i) * 0.42;
    g.add(mesh(cyl(0.035, 0.045, 0.2, 18), m.chrome, x, TOP + 0.08, side * 0.2));
    const peg = mesh(box(0.14, 0.06, 0.2, 0.03), m.chrome, x, TOP - 0.06, side * 0.6);
    g.add(peg);
    // The dead length from nut to post.
    const a = v3(SCALE, STRING_Y, stringZ(i)), b = v3(x, TOP + 0.13, side * 0.2);
    const s = mesh(cyl(RADII[i], RADII[i], a.distanceTo(b), 6), m.nickel);
    s.position.copy(a).lerp(b, 0.5);
    s.quaternion.setFromUnitVectors(v3(0, 1, 0), b.clone().sub(a).normalize());
    g.add(s);
  }

  // The strings. The low three are wound.
  const strings = RADII.map((r, i) => {
    const geometry = new THREE.CylinderGeometry(r, r, SCALE, 10, 220);
    geometry.rotateZ(-PI / 2).translate(SCALE / 2, 0, 0);
    // Along the length on u, so the winding ridges run round it.
    const uv = geometry.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getY(k), uv.getX(k));
    const wound = i < 3;
    const material = vibrate(new THREE.MeshStandardMaterial({ color: wound ? "#e6ddcb" : "#f4f6f8", metalness: 1, roughness: wound ? 0.3 : 0.14, ...(wound && { normalMap: tex.windingNormals(SCALE / 0.0125), normalScale: new THREE.Vector2(1.1, 1.1) }) }), shapes[i]);
    const s = mesh(geometry, material, 0, STRING_Y, stringZ(i));
    s.customDepthMaterial = vibrate(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), shapes[i]);
    s.frustumCulled = false;
    g.add(s);
    return s;
  });

  // Jack plate on the edge, with the lead plugged in.
  const jack = new THREE.Group();
  jack.add(mesh(cyl(0.2, 0.2, 0.03), m.chrome), mesh(cyl(0.09, 0.09, 0.12, 6), m.nickel, 0, 0.06, 0), mesh(cyl(0.075, 0.095, 0.5), m.brass, 0, 0.34, 0), mesh(cyl(0.05, 0.07, 0.16), m.rubber, 0, 0.66, 0));
  jack.position.set(-1.32, TOP / 2, 1.33);
  jack.rotation.set(PI / 2, 0, 0.62);
  g.add(jack);
  const lead = new THREE.Object3D();
  lead.position.y = 0.72;
  jack.add(lead);
  return { group: g, strings, lead };
}

// ── Pedals ─────────────────────────────────────────────────────────────

export const BOARD: EffectType[] = ["overdrive", "fuzz", "chorus", "delay"];

/** Something on the gear you can put your hand on: where it is, and how big. */
export type Grip = { key: string; at: THREE.Object3D; r: number };

export function buildPedal(m: Shared, type: EffectType, glow: THREE.Texture) {
  const d = EFFECT_DESIGNS[type];
  const plan = tex.pedalPlan(d);
  const g = new THREE.Group();
  const SLOPE = 0.145, W = 0.78 * plan.wide, FACE = 0.7 * plan.wide + 0.08 * (plan.wide - 1);
  const shell = box(W, 0.36, 1.28, 0.06);
  const p = shell.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setY(i, p.getY(i) - p.getZ(i) * SLOPE);
  shell.computeVertexNormals();
  const paint = new THREE.MeshPhysicalMaterial({ color: d.color, metalness: 0.25, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.06 });
  g.add(mesh(shell, paint, 0, 0.21, 0), mesh(box(W - 0.06, 0.05, 1.2, 0.02), m.rubber, 0, 0.025, 0));

  const top = new THREE.Group();
  top.position.y = 0.393;
  top.rotation.x = Math.atan(SLOPE);
  g.add(top);
  const face = mesh(new THREE.PlaneGeometry(FACE, 1.166), new THREE.MeshPhysicalMaterial({ map: tex.pedalFace(d), transparent: true, roughness: 0.5, clearcoat: 1, clearcoatRoughness: 0.1, polygonOffset: true, polygonOffsetFactor: -2 }), 0, 0.002, 0);
  face.rotation.x = -PI / 2;
  face.castShadow = false;
  top.add(face);
  const at = (px: number, py: number): [number, number] => [(px / plan.w - 0.5) * FACE, (py / 1000 - 0.5) * 1.166];

  const mark = new THREE.MeshStandardMaterial({ color: "#fff4df", roughness: 0.4 });
  const throwZ = 158 * 1.166 / 1000;
  const knobs = d.params.map((_, i) => {
    const k = new THREE.Group();
    const [x, z] = at(plan.x[i], plan.y);
    if (plan.faders) {
      const slot = mesh(new THREE.BoxGeometry(0.022, 0.006, throwZ * 2 + 0.05), m.rubber, x, 0.003, z);
      top.add(slot);
      k.add(mesh(box(0.105, 0.09, 0.062, 0.014), m.black, 0, 0.05, 0), mesh(new THREE.BoxGeometry(0.1, 0.004, 0.01), mark, 0, 0.096, 0));
    } else k.add(mesh(cyl(0.082, 0.09, 0.05, 28), m.black, 0, 0.025, 0), mesh(cyl(0.066, 0.07, 0.11, 18), m.black, 0, 0.1, 0), mesh(new THREE.BoxGeometry(0.014, 0.008, 0.066), mark, 0, 0.157, -0.03));
    k.position.set(x, 0, z);
    top.add(k);
    return k;
  });

  const [lx, lz] = at(plan.w / 2, 724);
  const lampMat = new THREE.MeshStandardMaterial({ color: "#3a0f0a", emissive: SIGNAL, emissiveIntensity: 0, roughness: 0.2 });
  top.add(mesh(cyl(0.036, 0.036, 0.016, 24), m.chrome, lx, 0.008, lz), mesh(new THREE.SphereGeometry(0.024, 18, 12), lampMat, lx, 0.018, lz));
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: SIGNAL, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
  halo.position.set(lx, 0.05, lz);
  halo.scale.setScalar(0.5);
  top.add(halo);

  const [sx, sz] = at(plan.w / 2, 860);
  const plunger = new THREE.Group();
  plunger.add(mesh(cyl(0.062, 0.062, 0.13, 30), m.chrome, 0, 0.09, 0), mesh(new THREE.SphereGeometry(0.063, 30, 10, 0, PI * 2, 0, PI / 2).scale(1, 0.32, 1), m.chrome, 0, 0.155, 0));
  plunger.position.set(sx, 0, sz);
  top.add(plunger, mesh(cyl(0.105, 0.105, 0.045, 6), m.nickel, sx, 0.023, sz), mesh(cyl(0.135, 0.135, 0.012, 34), m.nickel, sx, 0.006, sz));

  // A jack each side.
  for (const s of [1, -1]) {
    const plug = mesh(cyl(0.055, 0.055, 0.17, 24), m.brass, s * (W / 2 + 0.07), 0.2, -0.1);
    plug.rotation.z = PI / 2;
    g.add(plug);
  }
  g.traverse((o) => { o.userData.pedal = type; });
  const grips: Grip[] = [...d.params.map((spec, i) => ({ key: spec.key, at: knobs[i], r: 0.1 })), { key: "on", at: plunger, r: 0.13 }];
  return {
    type, group: g, grips, halfWidth: W / 2,
    set(on: number, press: number) {
      lampMat.emissiveIntensity = on * 5;
      halo.material.opacity = on * 0.85;
      plunger.position.y = -press * 0.05;
    },
    turn(params: Record<string, number>) {
      const z = at(0, plan.y)[1];
      d.params.forEach((spec, i) => {
        if (plan.faders) knobs[i].position.z = z - ((params[spec.key] - 5) / 5) * throwZ;
        else knobs[i].rotation.y = -(params[spec.key] - 5) * 0.47;
      });
    },
  };
}
export type Pedal = ReturnType<typeof buildPedal>;

// ── Amp ────────────────────────────────────────────────────────────────

/** A cabinet shell: one rounded box with openings cut through the front. */
export function shellGeometry(w: number, h: number, d: number, holes: [number, number, number, number][]) {
  const s = new THREE.Shape();
  roundedRect(s, -w / 2, 0, w, h, 0.16);
  for (const [x, y, hw, hh] of holes) s.holes.push(roundedRect(new THREE.Path(), x, y, hw, hh, 0.08) as THREE.Path);
  return slab(s, d, 0.05, 4);
}

/** The stuff a cabinet is covered in, and how to change it. */
export function covering() {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.72, bumpScale: 2.2 });
  return {
    material,
    dress(model: AmpModelId) {
      const look = AMP_LOOKS[model];
      material.map?.dispose();
      material.bumpMap?.dispose();
      material.map = tex.coveringColor(look);
      material.bumpMap = tex.coveringBump(look.grain);
      for (const t of [material.map, material.bumpMap]) t.repeat.setScalar(look.grain === "wood" ? 0.5 : 1.1);
      material.roughness = look.grain === "smooth" ? 0.3 : look.grain === "wood" ? 0.38 : 0.72;
      material.metalness = model === "lumen" ? 0.75 : 0;
      material.needsUpdate = true;
    },
  };
}
/** The cloth, slats or steel in front of the speakers. */
export function grilleMaterial() {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.9, transparent: true });
  return {
    material,
    dress(model: AmpModelId) {
      const { grille } = AMP_LOOKS[model];
      material.map?.dispose();
      material.map = tex.grilleCloth(grille);
      material.metalness = grille.kind === "plate" || grille.kind === "slats" ? 0.6 : 0;
      material.roughness = material.metalness ? 0.4 : 0.9;
      material.needsUpdate = true;
    },
  };
}

function knobParts(look: KnobLook, m: Shared, pointer: THREE.Material) {
  const parts: THREE.Mesh[] = [];
  const add = (g: THREE.BufferGeometry, mat: THREE.Material, z: number) => { g.rotateX(PI / 2); parts.push(mesh(g, mat, 0, 0, z)); };
  if (look === "chicken") {
    add(cyl(0.12, 0.13, 0.06), m.cream, 0.03);
    const beak = new THREE.Shape([[-0.05, -0.12], [0.05, -0.12], [0.06, 0.02], [0.016, 0.175], [-0.016, 0.175], [-0.06, 0.02]].map(([x, y]) => new THREE.Vector2(x, y)));
    parts.push(mesh(slab(beak, 0.14, 0.012, 3), m.cream, 0, 0, 0.11));
  } else if (look === "dome") {
    add(cyl(0.125, 0.15, 0.13), m.brass, 0.065);
    parts.push(mesh(new THREE.SphereGeometry(0.125, 36, 12, 0, PI * 2, 0, PI / 2).rotateX(PI / 2).scale(1, 1, 0.35), m.brass, 0, 0, 0.13));
  } else {
    const chrome = look === "knurled";
    add(cyl(0.145, 0.155, 0.04), chrome ? m.steel : m.black, 0.02);
    add(cyl(0.105, 0.115, 0.17, chrome ? 22 : 40), chrome ? m.chrome : m.black, 0.12);
    if (!chrome) add(cyl(0.08, 0.08, 0.01), m.chrome, 0.206);
  }
  if (look !== "chicken") parts.push(mesh(new THREE.BoxGeometry(0.018, 0.09, 0.012), pointer, 0, look === "dome" ? 0.085 : 0.065, look === "dome" ? 0.158 : 0.212));
  return parts;
}

function buildTube(m: Shared, h: number, r: number, bottle: boolean, glowMap: THREE.Texture) {
  const g = new THREE.Group();
  const profile = bottle
    ? [[0.62, 0], [0.66, 0.12], [0.94, 0.3], [1, 0.42], [0.96, 0.55], [0.7, 0.72], [0.64, 0.84], [0.5, 0.95], [0.2, 0.995], [0, 1]]
    : [[0.9, 0], [1, 0.05], [1, 0.8], [0.88, 0.92], [0.4, 0.985], [0.1, 1.03], [0, 1.05]];
  const curve = new THREE.SplineCurve(profile.map(([x, y]) => new THREE.Vector2(x * r, y * h))).getPoints(40).map((p) => new THREE.Vector2(Math.max(0, p.x), p.y));
  // Only the reflections of clear glass: black, added over what's behind it.
  const glass = mesh(new THREE.LatheGeometry(curve, 36), new THREE.MeshPhysicalMaterial({ color: "#000000", roughness: 0.03, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.02, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }), 0, 0, 0);
  glass.castShadow = false;
  // The mirrored getter flash inside the crown.
  const flash = mesh(new THREE.LatheGeometry(curve.filter((p) => p.y > h * 0.84).map((p) => new THREE.Vector2(p.x * 0.97, p.y * 0.992)), 32), new THREE.MeshStandardMaterial({ color: "#c9c4bd", metalness: 1, roughness: 0.16, side: THREE.DoubleSide }));
  const plate = new THREE.MeshStandardMaterial({ color: "#4a4a4e", metalness: 0.75, roughness: 0.55 });
  const pw = r * (bottle ? 0.92 : 1.1);
  g.add(glass, flash, mesh(cyl(r * 0.72, r * 0.72, h * 0.16, 28), m.black, 0, -h * 0.07, 0));
  for (const s of [-1, 1]) g.add(mesh(box(pw * 0.42, h * 0.44, r * 0.62, 0.012), plate, s * pw * 0.33, h * 0.42, 0));
  const mica = new THREE.MeshStandardMaterial({ color: "#cfc6b4", roughness: 0.5, transparent: true, opacity: 0.8 });
  for (const y of [0.19, 0.655]) g.add(mesh(cyl(r * 0.62, r * 0.62, 0.012, 24), mica, 0, h * y, 0));
  const heater = new THREE.MeshBasicMaterial({ color: "#ff7a24" });
  g.add(mesh(cyl(r * 0.075, r * 0.075, h * 0.5, 10), heater, 0, h * 0.42, r * 0.06));
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowMap, color: "#ff6a1a", blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.6 }));
  halo.position.set(0, h * 0.42, r * 1.1);
  halo.scale.set(r * 5, h * 1.5, 1);
  g.add(halo);
  return { group: g, heat(v: number) { heater.color.setRGB(0.9 + v * 4.2, 0.2 + v * 1.55, 0.03 + v * 0.42); halo.material.opacity = 0.22 + v * 0.62; } };
}

export const HEAD = { w: 6.8, h: 2.55, d: 2.4 };
const PLATE = { w: 6.2, h: 0.727, y: 0.2 };

/** A toggle's lever, pivoting where it meets the panel. */
function lever(m: Shared) {
  const g = new THREE.Group(), bat = new THREE.Group();
  const nut = mesh(cyl(0.075, 0.075, 0.03, 6), m.nickel, 0, 0, 0.015);
  nut.rotation.x = PI / 2;
  const stem = mesh(cyl(0.042, 0.026, 0.2, 20).translate(0, 0.1, 0), m.chrome);
  bat.add(stem, mesh(new THREE.SphereGeometry(0.042, 20, 12), m.chrome, 0, 0.2, 0));
  bat.position.z = 0.03;
  g.add(nut, bat);
  // Up is on, leaning out from the panel either way.
  return { group: g, set(v: number) { bat.rotation.x = PI / 2 - 0.62 * (v * 2 - 1); } };
}

/** `working` gives the head its own switches and a power switch, for a head you can really operate. */
export function buildHead(m: Shared, glowMap: THREE.Texture, working = false) {
  const group = new THREE.Group();
  const cover = covering();
  const piping = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.45 });
  const front = HEAD.d / 2;
  const win: [number, number, number, number] = [-3.1, 1.08, 6.2, 1.24];
  group.add(mesh(shellGeometry(HEAD.w, HEAD.h, HEAD.d, [win, [-PLATE.w / 2, PLATE.y, PLATE.w, PLATE.h]]), cover.material, 0, 0, 0));
  const rim = new THREE.CatmullRomCurve3(roundedRect(new THREE.Path(), win[0], win[1], win[2], win[3], 0.08).getSpacedPoints(240).map((p) => v3(p.x, p.y, front + 0.005)), true);
  const bead = mesh(new THREE.TubeGeometry(rim, 300, 0.028, 8, true), piping);
  group.add(bead);

  // Chassis behind the window.
  // A dark liner, so the valves glow in shade and not in a cream box.
  const liner = mesh(new THREE.BoxGeometry(6.17, 1.21, 2.25), new THREE.MeshStandardMaterial({ color: "#1d1613", roughness: 0.7, side: THREE.BackSide }), 0, 1.7, 0.1);
  liner.castShadow = false;
  group.add(liner, mesh(box(6.1, 0.1, 1.9, 0.02), m.steel, 0, 1.1, 0.05));
  for (const y of [1.55, 1.98]) { const bar = mesh(cyl(0.024, 0.024, 6.24, 14), m.chrome, 0, y, front - 0.08); bar.rotation.z = PI / 2; group.add(bar); }
  const transformer = mesh(box(1.05, 0.86, 0.9, 0.05), m.black, 2.35, 1.58, -0.1);
  group.add(transformer, mesh(box(1.08, 0.3, 0.94, 0.03), m.brass, 2.35, 1.58, -0.1));
  const tubes = [
    ...[-2.55, -2.02, -1.5].map((x) => ({ x, t: buildTube(m, 0.7, 0.135, false, glowMap) })),
    ...[-0.75, 0.0, 0.75, 1.5].map((x) => ({ x, t: buildTube(m, 1.02, 0.29, true, glowMap) })),
  ].map(({ x, t }) => { t.group.position.set(x, 1.24, 0.12); group.add(t.group); return t; });
  // Two lamps light the chassis and the inside of the box from where the valves are.
  const lamps = [-1.6, 0.6].map((x) => { const l = new THREE.PointLight("#ff7a2a", 0, 6, 1.6); l.position.set(x, 1.75, 0.5); return l; });

  const handle = mesh(box(1.7, 0.1, 0.3, 0.05), m.rubber, 0, HEAD.h + 0.12, 0);
  group.add(handle);
  for (const s of [-1, 1]) group.add(mesh(box(0.26, 0.16, 0.34, 0.03), m.chrome, s * 0.82, HEAD.h + 0.05, 0));
  const corners = cornerCaps(HEAD, m.chrome);
  group.add(corners);
  for (const x of [-2.9, 2.9]) for (const z of [-0.8, 0.8]) group.add(mesh(cyl(0.16, 0.18, 0.12), m.rubber, x, -0.05, z));

  // The faceplate and everything on it is rebuilt when the amp changes.
  const plateMat = new THREE.MeshPhysicalMaterial({ roughness: 0.34, metalness: 0.35, clearcoat: 0.4 });
  const plate = mesh(new THREE.PlaneGeometry(PLATE.w, PLATE.h), plateMat, 0, PLATE.y + PLATE.h / 2, front - 0.1);
  group.add(plate);
  const jewelMat = new THREE.MeshPhysicalMaterial({ roughness: 0.12, clearcoat: 1, flatShading: true });
  const jewel = mesh(new THREE.SphereGeometry(0.1, 9, 6, 0, PI * 2, 0, PI / 2).rotateX(PI / 2), jewelMat, 0, PLATE.y + PLATE.h * 0.58, front - 0.09);
  const jewelRing = mesh(new THREE.TorusGeometry(0.112, 0.022, 12, 40), m.chrome, 0, jewel.position.y, front - 0.09);
  const jewelHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowMap, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
  jewelHalo.scale.setScalar(0.9);
  const inputX = (130 / 2560 - 0.5) * PLATE.w;
  const plug = mesh(cyl(0.075, 0.075, 0.42), m.brass, inputX, PLATE.y + PLATE.h * 0.56, front + 0.12);
  plug.rotation.x = PI / 2;
  const socket = mesh(cyl(0.13, 0.13, 0.05, 6), m.nickel, inputX, plug.position.y, front - 0.08);
  socket.rotation.x = PI / 2;
  group.add(jewel, jewelRing, jewelHalo, plug, socket);
  const input = v3(inputX, plug.position.y, front + 0.36);

  const pointer = new THREE.MeshStandardMaterial({ roughness: 0.4 });
  let knobs: { key: string; group: THREE.Group }[] = [];
  let switches: { key: string; group: THREE.Group; set: (v: number) => void; v: number }[] = [];
  const free = (o: THREE.Object3D) => o.traverse((c) => { if (c instanceof THREE.Mesh) c.geometry.dispose(); });

  return {
    group, input, lamps,
    /** Everything on the panel you can move. */
    grips: (): Grip[] => [...knobs.map((k) => ({ key: k.key, at: k.group, r: 0.155 })), ...switches.map((s) => ({ key: s.key, at: s.group, r: 0.15 }))],
    /** Dresses the head as one of the ten amps. */
    dress(model: AmpModelId) {
      const look = AMP_LOOKS[model], design = AMP_DESIGNS[model];
      cover.dress(model);
      piping.color.set(look.piping ?? "#0c0c0d");
      corners.visible = !!look.corners;
      plateMat.map?.dispose();
      plateMat.map = tex.faceplate(look, design.name, design.knobs, working ? design.switches : undefined);
      const at = tex.panel(design.knobs.length, working ? design.switches.length : undefined);
      const x = (f: number) => (f - 0.5) * PLATE.w;
      jewel.position.x = jewelRing.position.x = x(at.jewel);
      jewelHalo.position.set(x(at.jewel), jewel.position.y, front + 0.06);
      plateMat.needsUpdate = true;
      jewelMat.color.set(look.jewel);
      jewelMat.emissive.set(look.jewel);
      jewelHalo.material.color.set(look.jewel);
      pointer.color.set(look.knob === "dome" ? "#1d1209" : "#ffffff");
      for (const k of [...knobs, ...switches]) { free(k.group); k.group.removeFromParent(); }
      knobs = design.knobs.map(({ key }, i) => {
        const g = new THREE.Group();
        g.add(...knobParts(look.knob, m, pointer));
        g.position.set(x(at.knobs[i]), PLATE.y + PLATE.h * 0.58, front - 0.1);
        g.traverse((o) => { o.userData.knob = key; });
        group.add(g);
        return { key, group: g };
      });
      switches = [...design.switches.map((s, i) => [s.key, at.switches[i]] as const), ["power", at.power] as const].flatMap(([key, f]) => {
        if (!f) return [];
        const l = lever(m);
        l.group.position.set(x(f), PLATE.y + PLATE.h * 0.56, front - 0.1);
        l.set(0);
        group.add(l.group);
        return [{ key, v: 0, ...l }];
      });
    },
    /** Eases each switch towards where it should be; true while one is still moving. */
    flick(on: (key: string) => boolean, step: number) {
      let moving = false;
      for (const s of switches) {
        const to = on(s.key) ? 1 : 0;
        if (Math.abs(to - s.v) < 0.004) { if (s.v !== to) s.set((s.v = to)); continue; }
        s.set((s.v += (to - s.v) * step));
        moving = true;
      }
      return moving;
    },
    turn(values: Record<string, unknown>) {
      for (const k of knobs) k.group.rotation.z = (135 - 27 * Number(values[k.key] ?? 5)) * (PI / 180);
    },
    heat(v: number, power: number) {
      for (const t of tubes) t.heat(v);
      for (const l of lamps) l.intensity = 3 + v * 26;
      jewelMat.emissiveIntensity = 0.15 + power * 2.2;
      jewelHalo.material.opacity = power * 0.7;
    },
  };
}
export type Head = ReturnType<typeof buildHead>;

export function cornerCaps({ w, h, d }: { w: number; h: number; d: number }, material: THREE.Material) {
  const cap = box(0.34, 0.34, 0.34, 0.09);
  const parts: THREE.BufferGeometry[] = [];
  for (const x of [-1, 1]) for (const y of [0, 1]) for (const z of [-1, 1]) parts.push(cap.clone().translate(x * (w / 2 - 0.14), y ? h - 0.14 : 0.14, z * (d / 2 - 0.14)));
  const merged = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  cap.dispose();
  return mesh(merged, material);
}

// ── Cabinet, speaker, mic ──────────────────────────────────────────────

export const CAB = { w: 6.8, h: 5.0, d: 3.0 };
/** Off-centre in its box, as in a lot of 1×12s. */
export const SPEAKER = { x: 1.32, y: 2.5, r: 1.52, z: CAB.d / 2 - 0.3 };

/** How each speaker looks once the cloth is off. */
const SPEAKER_LOOKS: Record<SpeakerId, { frame: string; paper: string; cap: string; shiny: boolean }> = {
  stock: { frame: "#17181b", paper: "#ffffff", cap: "#e8e2d6", shiny: true },
  "ceramic-25": { frame: "#2c4a35", paper: "#a89c90", cap: "#5a4a3a", shiny: false },
  "ceramic-70": { frame: "#141416", paper: "#4c4a4a", cap: "#26262a", shiny: false },
  "alnico-15": { frame: "#2f6fc4", paper: "#f4e8d4", cap: "#b58f52", shiny: false },
  "american-12": { frame: "#8a8f96", paper: "#8f8d8a", cap: "#d9dde2", shiny: true },
  "neo-100": { frame: "#101113", paper: "#3a3d44", cap: "#c4cad2", shiny: true },
};

/** A 12-inch speaker facing +z: frame, doped edge, paper cone, dust cap. */
export function buildSpeaker(m: Shared) {
  const speaker = new THREE.Group();
  const lathe = (points: [number, number][], material: THREE.Material, seg = 96) => mesh(new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), seg).rotateX(PI / 2), material);
  const frame = new THREE.MeshPhysicalMaterial({ color: "#17181b", metalness: 0.5, roughness: 0.4, clearcoat: 0.5, side: THREE.DoubleSide });
  speaker.add(lathe([[1.3, -0.04], [1.33, 0.035], [1.5, 0.045], [1.53, 0.02], [1.53, 0]], frame));
  for (let i = 0; i < 8; i++) { const a = (i + 0.5) * (PI / 4); const b = mesh(cyl(0.05, 0.05, 0.05, 6).rotateX(PI / 2), m.chrome, Math.cos(a) * 1.425, Math.sin(a) * 1.425, 0.06); speaker.add(b); }
  const edge = lathe(Array.from({ length: 25 }, (_, i) => { const t = i / 24; return [1.14 + t * 0.18, 0.015 + Math.abs(Math.sin(t * PI * 2)) * 0.035] as [number, number]; }), new THREE.MeshPhysicalMaterial({ color: "#1a1512", roughness: 0.5, clearcoat: 0.8, clearcoatRoughness: 0.3, side: THREE.DoubleSide }));
  speaker.add(edge);
  const moving = new THREE.Group();
  const paper = new THREE.MeshStandardMaterial({ map: tex.conePaper(), roughness: 0.82, side: THREE.DoubleSide });
  moving.add(lathe(Array.from({ length: 90 }, (_, i) => { const t = i / 89, r = 0.4 + t * 0.75; return [r, -0.62 + Math.pow(t, 0.72) * 0.63 + Math.sin(t * PI * 2 * 9) * 0.0055 * (t > 0.35 && t < 0.97 ? 1 : 0)] as [number, number]; }), paper, 128));
  const cap = new THREE.MeshPhysicalMaterial({ color: "#e8e2d6", metalness: 0.9, roughness: 0.26, clearcoat: 0.6, side: THREE.DoubleSide });
  moving.add(lathe(Array.from({ length: 18 }, (_, i) => { const a = (i / 17) * (PI / 2); return [Math.sin(a) * 0.43, -0.6 + Math.cos(a) * 0.2] as [number, number]; }), cap));
  speaker.add(moving);
  return {
    group: speaker,
    push(v: number) { moving.position.z = v; },
    look(id: SpeakerId) {
      const l = SPEAKER_LOOKS[id];
      frame.color.set(l.frame);
      paper.color.set(l.paper);
      cap.color.set(l.cap);
      cap.metalness = l.shiny ? 0.9 : 0;
      cap.roughness = l.shiny ? 0.26 : 0.75;
    },
  };
}

export function buildCab(m: Shared) {
  const group = new THREE.Group();
  const cover = covering(), weave = grilleMaterial(), cloth = weave.material;
  const front = CAB.d / 2;
  const casing = new THREE.Group();
  group.add(casing);
  casing.add(mesh(shellGeometry(CAB.w, CAB.h, CAB.d, [[-3.12, 0.28, 6.24, 4.44]]), cover.material));
  // The board the speaker bolts to, painted.
  const paint = new THREE.MeshStandardMaterial({ color: BAFFLE, roughness: 0.75 });
  const [board, flood] = [[6.4, 4.6], [26, 26]].map(([w, h]) => {
    const s = roundedRect(new THREE.Shape(), -w / 2, CAB.h / 2 - h / 2, w, h, 0.05) as THREE.Shape;
    s.holes.push(new THREE.Path().absarc(SPEAKER.x, SPEAKER.y, SPEAKER.r - 0.08, 0, PI * 2));
    return mesh(new THREE.ShapeGeometry(s, 64), paint, 0, 0, SPEAKER.z);
  });
  group.add(board, flood);
  const grille = mesh(new THREE.PlaneGeometry(6.3, 4.5), cloth, 0, CAB.h / 2, front - 0.09);
  const corners = cornerCaps(CAB, m.chrome);
  casing.add(grille, corners);

  const speaker = buildSpeaker(m);
  speaker.group.position.set(SPEAKER.x, SPEAKER.y, SPEAKER.z);
  group.add(speaker.group);

  // Air: rings of pressure leaving the cone, drawn from the last second of output level.
  const airUniforms = { uLevel: { value: null as THREE.Texture | null }, uFade: { value: 0 } };
  const air = new THREE.Mesh(new THREE.PlaneGeometry(22, 22), new THREE.ShaderMaterial({
    uniforms: airUniforms, transparent: true, depthWrite: false,
    vertexShader: "varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `varying vec2 vP; uniform sampler2D uLevel; uniform float uFade;
      void main() {
        float r = length(vP) - 1.5;
        if (r < 0.0) discard;
        float age = r / 6.5;
        if (age > 1.0) discard;
        float l = texture2D(uLevel, vec2(age, 0.5)).r;
        float ring = 0.5 + 0.5 * sin(r * 15.0 - 1.57);
        float aa = fwidth(r) * 15.0;
        ring = smoothstep(0.5 - aa, 0.5 + aa, ring);
        gl_FragColor = vec4(vec3(0.72, 0.8, 1.0), ring * l * (1.0 - age) * 0.34 * uFade);
      }`,
  }));
  air.position.set(SPEAKER.x, SPEAKER.y, SPEAKER.z + 0.012);
  group.add(air);

  return {
    group, air: airUniforms,
    dress(model: AmpModelId) {
      cover.dress(model);
      weave.dress(model);
      corners.visible = !!AMP_LOOKS[model].corners;
    },
    /** 0 = a cabinet; 1 = the cloth is off and the box has opened out of shot, leaving the speaker on its board. */
    open(v: number) {
      cloth.opacity = 1 - Math.min(1, v * 1.6);
      grille.visible = cloth.opacity > 0.01;
      grille.castShadow = v < 0.3;
      const s = 1 + Math.max(0, v - 0.45) * 5;
      casing.scale.set(s, s, 1);
      casing.position.set(SPEAKER.x * (1 - s), SPEAKER.y * (1 - s), 0);
      casing.visible = v < 0.999;
      flood.visible = v > 0.5;
    },
    push: speaker.push,
  };
}
export type Cab = ReturnType<typeof buildCab>;

/** An instrument mic on a stand. Its capsule is at the origin, pointing down −z. */
export function buildMic(m: Shared) {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshPhysicalMaterial({ color: "#2b2d31", metalness: 0.7, roughness: 0.42, clearcoat: 0.3 });
  const part = (geometry: THREE.BufferGeometry, material: THREE.Material, z: number) => { geometry.rotateX(PI / 2); const o = mesh(geometry, material, 0, 0, z); g.add(o); return o; };
  part(cyl(0.155, 0.155, 0.05, 40), m.steel, 0.025);
  part(cyl(0.165, 0.165, 0.2, 40), m.rubber, 0.15);
  for (let i = 0; i < 5; i++) part(cyl(0.17, 0.17, 0.014, 40), m.steel, 0.08 + i * 0.036);
  part(cyl(0.118, 0.16, 0.2, 40), bodyMat, 0.35);
  part(cyl(0.105, 0.12, 0.95, 40), bodyMat, 0.92);
  part(cyl(0.112, 0.112, 0.05, 40), m.chrome, 1.4);
  part(cyl(0.09, 0.09, 0.3, 30), m.rubber, 1.57);
  const clip = mesh(box(0.2, 0.42, 0.34, 0.05), m.rubber, 0, -0.16, 0.95);
  const stand = mesh(cyl(0.05, 0.05, 1, 18), m.chrome, 0, 0, 0.95);
  g.add(clip, stand);
  g.traverse((o) => { o.userData.mic = true; });
  return { group: g, height(y: number) { stand.scale.y = y; stand.position.y = -y / 2 - 0.3; } };
}

// ── The lead ───────────────────────────────────────────────────────────

export const cableGeometry = (points: THREE.Vector3[], smooth: number) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, false, "centripetal"), smooth, 0.055, 12);

/** A signal-coloured cable; light runs down it in step with what you're hearing. `order` is its place in the chain, and `step` how much of the last couple of seconds one cable shows. */
export function buildCable(points: THREE.Vector3[], level: THREE.Texture, order: number, smooth = 220, step = 0.16) {
  const material = new THREE.MeshPhysicalMaterial({ color: SIGNAL, roughness: 0.38, clearcoat: 0.7, clearcoatRoughness: 0.2 });
  const place = { uOrder: { value: order }, uStep: { value: step } };
  material.userData = place;
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, place, { uLevel: { value: level } });
    s.vertexShader = "varying float vAlong;\n" + s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvAlong = uv.x;");
    s.fragmentShader = "varying float vAlong; uniform sampler2D uLevel; uniform float uOrder; uniform float uStep;\n" + s.fragmentShader.replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
      totalEmissiveRadiance += vec3(0.16, 1.0, 0.72) * 1.5 * texture2D(uLevel, vec2((uOrder + vAlong) * uStep, 0.5)).r;`);
  };
  return mesh(cableGeometry(points, smooth), material);
}
