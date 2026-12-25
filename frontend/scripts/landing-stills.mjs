/* Photographs the landing page's 3D rig for the times it can't be drawn live, and for the moment before it is.
   Run it again whenever components/landing/rig changes, against a running server on a machine with a GPU:
   node scripts/landing-stills.mjs [http://localhost:3000] */
import { mkdir, rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import sharp from "sharp";

const base = process.argv[2] ?? "http://localhost:3000";
const out = new URL("../public/landing/", import.meta.url);
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });

const browser = await chromium.launch({ channel: "chrome", args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
await Promise.all([["wide", 1440, 900, 1.25], ["tall", 390, 844, 2]].map(async ([name, width, height, deviceScaleFactor]) => {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor });
  await page.goto(base);
  await page.waitForSelector('.journey[data-mode="live"]');
  // Only the rig, on nothing: the page paints the set behind it.
  await page.addStyleTag({ content: "html, body, body *, .stage { background: transparent !important } body * { visibility: hidden !important } .stage canvas { visibility: visible !important }" });
  const shoot = async (file) => {
    await page.waitForTimeout(1500);
    const png = await page.screenshot({ omitBackground: true });
    await sharp(png).webp({ quality: 74, alphaQuality: 80, effort: 6 }).toFile(fileURLToPath(new URL(`${file}-${name}.webp`, out)));
  };
  for (const stop of ["strings", "pedals", "amp", "speaker", "rig"]) {
    await page.evaluate((id) => { const el = document.getElementById(id); scrollTo({ top: el.offsetTop + el.offsetParent.offsetTop + 2, behavior: "instant" }); }, stop);
    if (stop !== "amp") { await shoot(stop); continue; }
    const amps = page.locator("#amp .amp-chip");
    for (let i = 0; i < await amps.count(); i++) {
      const model = await amps.nth(i).getAttribute("data-model");
      await amps.nth(i).evaluate((b) => b.click());
      await shoot(`amp-${model}`);
    }
    await page.locator('#amp .amp-chip[data-model="halcyon"]').evaluate((b) => b.click());
  }
}));
await browser.close();
