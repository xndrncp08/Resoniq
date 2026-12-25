/* Cuts the app's artwork out of the landing page's photographs of the 3D rig: an amp for every tone, and the
   equipment in each area's header. Run it after scripts/landing-stills.mjs: node scripts/rig-cuts.mjs */
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const at = (path) => fileURLToPath(new URL(`../public/${path}`, import.meta.url));
await mkdir(at("rig"), { recursive: true });
const cut = (from, to, [left, top, width, height], size) =>
  sharp(at(`landing/${from}-wide.webp`)).extract({ left, top, width, height }).resize(size).webp({ quality: 76, alphaQuality: 82, effort: 6 }).toFile(at(`rig/${to}.webp`));

const AMPS = ["lumen", "atlas", "juniper", "bellwether", "halcyon", "gilded", "monarch", "basalt", "foundry", "prism"];
await Promise.all([
  ...AMPS.map((m) => cut(`amp-${m}`, `amp-${m}`, [130, 345, 1490, 780], 840)),
  cut("strings", "strings", [300, 230, 1500, 895], 1100),
  cut("pedals", "pedals", [215, 565, 1410, 500], 1200),
  cut("speaker", "speaker", [720, 0, 1080, 1125], 820),
]);
