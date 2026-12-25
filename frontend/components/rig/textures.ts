import * as THREE from "three";
import type { AmpLook, GrilleLook } from "@/components/studio/looks";
import type { EffectDesign } from "@/lib/studio/patch";

/** Every surface on the rig is drawn here at load: no image downloads. Whoever asks for a texture disposes it. */

type Draw = (g: CanvasRenderingContext2D, w: number, h: number) => void;

export function draw(w: number, h: number, paint: Draw, opts: { repeat?: [number, number]; data?: boolean } = {}) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  paint(c.getContext("2d")!, w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (opts.repeat) t.repeat.set(...opts.repeat);
  t.anisotropy = 8;
  if (!opts.data) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// The same noise on every load.
function rng(seed: number) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

const grey = (v: number) => `rgb(${v},${v},${v})`;

/** Archivo at one of its widths, for lettering on the gear. Canvas needs the hashed family name next/font gives it. */
export function lettering(size: number, weight = 700, stretch = "normal") {
  const family = getComputedStyle(document.documentElement).getPropertyValue("--font-archivo") || "sans-serif";
  return `${weight} ${stretch} ${size}px ${family}`;
}

/** A normal map of tiny tilted facets: metal flake under lacquer. */
export function flakeNormals() {
  return draw(256, 256, (g, w, h) => {
    const r = rng(5);
    g.fillStyle = "rgb(128,128,255)";
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) {
      const a = r() * Math.PI * 2, tilt = r() * 70;
      g.fillStyle = `rgb(${128 + Math.cos(a) * tilt | 0},${128 + Math.sin(a) * tilt | 0},235)`;
      g.fillRect(r() * w, r() * h, 1 + r() * 1.4, 1 + r() * 1.4);
    }
  }, { data: true });
}

/** Height map for a covering. */
export function coveringBump(grain: AmpLook["grain"]) {
  return draw(256, 256, (g, w, h) => {
    const r = rng(7);
    g.fillStyle = grey(128);
    g.fillRect(0, 0, w, h);
    if (grain === "tweed") {
      for (let i = -h; i < w; i += 8) {
        g.strokeStyle = grey(i % 16 ? 190 : 70);
        g.lineWidth = 4;
        g.beginPath(); g.moveTo(i, 0); g.lineTo(i + h, h); g.stroke();
      }
    } else if (grain === "wood") {
      for (let y = 0; y < h; y += 2) { g.fillStyle = grey(100 + r() * 60 | 0); g.fillRect(0, y, w, 1 + r() * 2); }
    } else if (grain !== "smooth") {
      const big = grain === "leather" ? 2.4 : 1.5;
      for (let i = 0; i < 5200; i++) {
        g.fillStyle = grey(80 + r() * 110 | 0);
        g.beginPath(); g.arc(r() * w, r() * h, 0.6 + r() * big, 0, 7); g.fill();
      }
    }
  }, { data: true });
}

/** Colour variation for coverings that aren't one flat colour. */
export function coveringColor(look: Pick<AmpLook, "tolex" | "grain">) {
  return draw(256, 256, (g, w, h) => {
    const r = rng(9);
    g.fillStyle = look.tolex;
    g.fillRect(0, 0, w, h);
    if (look.grain === "tweed") {
      for (let i = -h; i < w; i += 8) {
        g.strokeStyle = i % 16 ? "rgba(255,240,200,.30)" : "rgba(70,40,10,.55)";
        g.lineWidth = i % 16 ? 2 : 3;
        g.beginPath(); g.moveTo(i, 0); g.lineTo(i + h, h); g.stroke();
      }
    } else if (look.grain === "wood") {
      for (let y = 0; y < h; y++) {
        const wave = Math.sin(y * 0.11) * 0.5 + Math.sin(y * 0.031 + 1) * 0.5;
        g.fillStyle = wave > 0 ? `rgba(20,8,2,${wave * 0.38 + r() * 0.12})` : `rgba(255,190,120,${-wave * 0.16 + r() * 0.05})`;
        g.fillRect(0, y, w, 1);
      }
    }
  });
}

export function grilleCloth(look: GrilleLook) {
  const a = look.accent ?? "#ffffff";
  return draw(256, 256, (g, w, h) => {
    g.fillStyle = look.color;
    g.fillRect(0, 0, w, h);
    if (look.kind === "cloth" || look.kind === "glass") {
      for (let y = 0; y < h; y += 8) for (let x = 0; x < w; x += 8) {
        g.fillStyle = (x + y) % 16 ? `${a}66` : "rgba(0,0,0,.42)";
        g.fillRect(x + 1, y + 1, 6, 6);
      }
    } else if (look.kind === "diamond") {
      for (let y = 0; y < h; y += 4) for (let x = 0; x < w; x += 4) { g.fillStyle = (x + y) % 8 ? "rgba(0,0,0,.35)" : "rgba(255,255,255,.06)"; g.fillRect(x, y, 3, 3); }
      g.strokeStyle = a;
      g.lineWidth = 5;
      for (let i = -1; i < 3; i++) for (const s of [1, -1]) { g.beginPath(); g.moveTo(i * 128, s > 0 ? 0 : h); g.lineTo(i * 128 + 256, s > 0 ? h : 0); g.stroke(); }
    } else if (look.kind === "slats") {
      for (let x = 0; x < w; x += 32) { const s = g.createLinearGradient(x, 0, x + 32, 0); s.addColorStop(0, "rgba(255,255,255,.7)"); s.addColorStop(0.7, "rgba(0,0,0,.12)"); s.addColorStop(0.85, "rgba(0,0,0,.8)"); g.fillStyle = s; g.fillRect(x, 0, 32, h); }
    } else {
      // Punched steel: hex plate and diamond plate read the same from the front row.
      g.fillStyle = "#050506";
      const r = look.kind === "hex" ? 11 : 8;
      for (let y = 0, row = 0; y <= h; y += 32, row++) for (let x = row % 2 ? 16 : 0; x <= w; x += 32) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
    }
  }, { repeat: [7, 5] });
}

/**
 * Where everything sits along the faceplate, 0–1, shared by the lettering and
 * the 3D parts. `switches` counts the amp's own; with any number, even none,
 * there's a power switch too. Leave it out for a head that's only for show.
 */
export function panel(knobs: number, switches?: number) {
  const row = (n: number, from: number, to: number) => Array.from({ length: n }, (_, i) => from + ((i + 0.5) * (to - from)) / n);
  if (switches === undefined) return { name: 0.36, knobs: row(knobs, 0.4, 0.9), switches: [], jewel: 0.945, power: null };
  const from = 0.405 - switches * 0.045;
  return { name: from - 0.012, knobs: row(knobs, 0.41, 0.885), switches: row(switches, from, 0.405), jewel: 0.916, power: 0.964 };
}

const LOGO: Record<AmpLook["logo"]["font"], (size: number) => string> = {
  script: (s) => `italic 700 ${s}px Georgia, serif`,
  serif: (s) => `600 ${s}px Georgia, serif`,
  block: (s) => lettering(s * 0.9, 800, "expanded"),
  mono: (s) => `600 ${s * 0.85}px ui-monospace, Menlo, monospace`,
};

/** The amp's faceplate: metal, its name, and the numbers round each control. */
export function faceplate(look: AmpLook, name: string, knobs: readonly { label: string }[], switches?: readonly { label: string }[]) {
  const at = panel(knobs.length, switches?.length);
  return draw(2560, 300, (g, w, h) => {
    const stops = look.panel.background.match(/(#[0-9a-f]{6}|rgba\([^)]*\))/gi) ?? ["#222222", "#111111"];
    const grad = g.createLinearGradient(0, 0, 0, h);
    stops.forEach((c, i) => grad.addColorStop(i / (stops.length - 1), c));
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
    if (look.panel.brushed) {
      const r = rng(3);
      for (let y = 0; y < h; y++) { g.fillStyle = `rgba(${r() > 0.5 ? "255,255,255" : "0,0,0"},${r() * 0.09})`; g.fillRect(0, y, w, 1); }
    }
    g.fillStyle = g.strokeStyle = look.panel.ink;
    g.textBaseline = "middle";
    const room = w * at.name - 250;
    g.font = LOGO[look.logo.font](118);
    g.font = LOGO[look.logo.font](Math.min(118, (118 * room) / g.measureText(name).width));
    g.fillText(name, 250, h * 0.52);
    g.textAlign = "center";
    knobs.forEach((k, i) => {
      const x = at.knobs[i] * w, y = h * 0.42;
      g.lineWidth = 4;
      for (let t = 0; t <= 10; t++) {
        const a = (-225 + t * 27) * (Math.PI / 180);
        g.beginPath(); g.moveTo(x + Math.cos(a) * 80, y + Math.sin(a) * 80); g.lineTo(x + Math.cos(a) * (t % 5 ? 89 : 96), y + Math.sin(a) * (t % 5 ? 89 : 96)); g.stroke();
      }
      g.font = lettering(31, 700, "semi-expanded");
      g.fillText(k.label.toUpperCase(), x, h * 0.89, (w * 0.475) / knobs.length - 8);
    });
    g.font = lettering(26, 700);
    g.fillText("INPUT", 130, h * 0.86);
    switches?.forEach((s, i) => g.fillText(s.label.toUpperCase(), at.switches[i] * w, h * 0.89, w * 0.045 - 6));
    if (at.power) g.fillText("POWER", at.power * w, h * 0.89);
  });
}

/** A pedal's enclosure, and where its controls are on its 600-to-the-unit-wide face. Four knobs need a wider box; a graphic EQ, wider still. */
export function pedalPlan(d: Pick<EffectDesign, "type" | "params">) {
  const n = d.params.length, faders = d.type === "eq";
  const wide = faders ? 1.75 : n > 3 ? 1.28 : 1;
  const w = Math.round(600 * wide), gap = faders ? w / (n + 0.7) : 176;
  return { wide, w, faders, x: d.params.map((_, i) => w / 2 + (i - (n - 1) / 2) * gap), y: faders ? 250 : 150 };
}

/** Artwork for the top of each pedal. One ink on the enclosure's own colour, like a real screen print. */
export function pedalFace(d: EffectDesign) {
  const ink = d.ink === "light" ? "#fff4df" : "#1a1712";
  const plan = pedalPlan(d);
  return draw(plan.w, 1000, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = g.strokeStyle = ink;
    g.lineWidth = 9;
    g.lineCap = "round";
    g.lineJoin = "round";
    const line = (width: number, points: [number, number][]) => { g.lineWidth = width; g.beginPath(); points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
    const c = w / 2;
    const art: Record<EffectDesign["type"], () => void> = {
      // A low sun with heat coming off it.
      overdrive: () => { g.beginPath(); g.arc(c, 640, 120, Math.PI, 0); g.fill(); for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(c, 640, 156 + i * 34, Math.PI, 0); g.lineWidth = 15 - i * 3.4; g.stroke(); } },
      // Moth wings.
      fuzz: () => { for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { g.lineWidth = 7; g.beginPath(); g.moveTo(c, 610); g.bezierCurveTo(c + s * 60, 380 + i * 26, c + s * (270 - i * 12), 360 + i * 38, c + s * (235 - i * 26), 520 + i * 26); g.bezierCurveTo(c + s * 190, 640, c + s * 60, 640, c, 610); g.stroke(); } g.beginPath(); g.ellipse(c, 580, 15, 74, 0, 0, 7); g.fill(); },
      // Swell.
      chorus: () => { for (let i = 0; i < 7; i++) line(5 + i * 1.7, Array.from({ length: 81 }, (_, k) => [60 + k * 6, 430 + i * 36 + Math.sin((60 + k * 6) / 42 + i * 0.85) * (24 - i * 1.5)])); },
      // Rooms inside rooms.
      delay: () => { for (let i = 0; i < 6; i++) { g.globalAlpha = 1 - i * 0.13; g.lineWidth = 13 - i * 1.9; g.strokeRect(86 + i * 40, 412 + i * 22, 428 - i * 80, 236 - i * 44); } g.globalAlpha = 1; },
      // Everything pressed towards the middle.
      compressor: () => { for (let i = 0; i < 5; i++) for (const s of [-1, 1]) line(14 - i * 2, Array.from({ length: 41 }, (_, k) => { const x = -1 + k / 20; return [c + x * 230, 535 + s * (14 + i * 27 * (0.35 + 0.65 * x * x))]; })); },
      // One big push upwards.
      boost: () => { for (let i = 0; i < 4; i++) line(30 - i * 7, [[c - 170, 560 - i * 44 + 60], [c, 460 - i * 24 + 20], [c + 170, 560 - i * 44 + 60]]); },
      // An anvil.
      distortion: () => { g.beginPath(); g.moveTo(80, 440); g.lineTo(520, 440); g.bezierCurveTo(500, 520, 400, 530, 372, 540); g.lineTo(372, 580); g.lineTo(440, 640); g.lineTo(160, 640); g.lineTo(228, 580); g.lineTo(228, 535); g.bezierCurveTo(180, 520, 110, 510, 80, 440); g.fill(); },
      // A mouth, opening.
      wah: () => { for (let i = 0; i < 5; i++) { g.lineWidth = 15 - i * 2.4; g.beginPath(); g.ellipse(c, 545, 215 - i * 36, 22 + i * 21, 0, 0, 7); g.stroke(); } },
      // A gate coming down.
      gate: () => { for (let i = 0; i < 9; i++) line(16, [[c - 200 + i * 50, 430], [c - 200 + i * 50, 640 - Math.abs(4 - i) * 42]]); },
      eq: () => {
        for (let i = 0; i < d.params.length; i++) { g.lineWidth = 3; g.globalAlpha = 0.55; for (let t = 0; t <= 10; t++) { const y = 92 + t * 31.6; g.beginPath(); g.moveTo(plan.x[i] - (t % 5 ? 36 : 50), y); g.lineTo(plan.x[i] + (t % 5 ? 36 : 50), y); g.stroke(); } }
        g.globalAlpha = 1;
      },
      // Contrails.
      flanger: () => { for (let i = 0; i < 9; i++) line(5 + (i % 3) * 5, [[70 + ((i * 97) % 190), 430 + i * 26], [w - 90 - ((i * 61) % 170), 430 + i * 26]]); g.beginPath(); g.moveTo(w - 60, 534); g.lineTo(w - 230, 470); g.lineTo(w - 190, 534); g.lineTo(w - 230, 598); g.fill(); },
      // Orbits.
      phaser: () => { for (let i = 0; i < 4; i++) { g.lineWidth = 9 - i; g.beginPath(); g.ellipse(c, 545, 225 - i * 12, 34 + i * 26, i * 0.42 - 0.6, 0, 7); g.stroke(); } g.beginPath(); g.arc(c, 545, 32, 0, 7); g.fill(); },
      // A heartbeat of bars.
      tremolo: () => { for (let i = 0; i < 13; i++) { const s = 0.25 + 0.75 * Math.abs(Math.sin(i * 0.78 + 0.4)); line(18, [[c - 216 + i * 36, 540 - s * 105], [c - 216 + i * 36, 540 + s * 105]]); } },
      // A nave.
      reverb: () => { for (let i = 0; i < 6; i++) { const r = 205 - i * 36; g.lineWidth = 13 - i * 1.7; g.beginPath(); g.moveTo(c - r, 650); g.lineTo(c - r, 560); g.quadraticCurveTo(c - r, 470 + i * 10, c, 405 + i * 25); g.quadraticCurveTo(c + r, 470 + i * 10, c + r, 560); g.lineTo(c + r, 650); g.stroke(); } },
    };
    art[d.type]();
    g.textAlign = "center";
    g.font = lettering(plan.faders ? 96 : 80, 900, "condensed");
    g.fillText(d.name, c, plan.faders ? 640 : 372, w * 0.87);
    g.font = lettering(plan.faders ? 34 : 32, 700, "semi-condensed");
    d.params.forEach((p, i) => g.fillText(p.label, plan.x[i], plan.faders ? 500 : 272, 160));
  });
}

/** Rosewood. */
export function fretboardWood() {
  return draw(1024, 128, (g, w, h) => {
    const r = rng(17);
    g.fillStyle = "#3a2018";
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) { g.fillStyle = r() > 0.6 ? "rgba(120,66,40,.25)" : "rgba(12,4,2,.4)"; g.fillRect(r() * w, r() * h, 30 + r() * 160, 1 + r() * 1.3); }
  });
}

/** Ridges of a wound string, along its length. */
export function windingNormals(turns: number) {
  return draw(16, 4, (g, w, h) => {
    for (let x = 0; x < w; x++) { g.fillStyle = `rgb(${128 + Math.cos((x / w) * Math.PI) * 105 | 0},128,205)`; g.fillRect(x, 0, 1, h); }
  }, { data: true, repeat: [turns, 1] });
}

/** Pressed paper, with the ribs of a speaker cone. Mapped radially: v runs centre to edge. */
export function conePaper() {
  return draw(512, 256, (g, w, h) => {
    const r = rng(29);
    g.fillStyle = "#c79a58";
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) { g.fillStyle = r() > 0.5 ? "rgba(255,226,170,.13)" : "rgba(70,38,10,.16)"; g.fillRect(r() * w, r() * h, 2 + r() * 12, 1); }
  }, { repeat: [3, 1] });
}

/** Soft round glow, for lamps and heaters. */
export function glow() {
  return draw(128, 128, (g) => {
    const s = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    s.addColorStop(0, "rgba(255,255,255,1)");
    s.addColorStop(0.18, "rgba(255,255,255,.55)");
    s.addColorStop(0.5, "rgba(255,255,255,.12)");
    s.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = s;
    g.fillRect(0, 0, 128, 128);
  });
}
