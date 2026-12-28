import { collectErrors } from "./errors";
import { expect, test, type Page } from "@playwright/test";
import { deleteAccount, signUp } from "./account";
import { defaultPatch, presetFile } from "@/lib/studio/patch";

// Fresh visitors see the consent banner; these specs aren't about it.
async function dismissConsent(page: Page) {
  const reject = page.getByRole("button", { name: "Reject optional" });
  if (await reject.isVisible().catch(() => false)) await reject.click();
}

async function openStudio(page: Page) {
  const errors = collectErrors(page);
  await page.goto("/feed");
  await dismissConsent(page);
  await page.goto("/studio");
  await expect(page.getByRole("heading", { name: "Amp Studio" })).toBeVisible();
  await page.getByRole("button", { name: /^Cabinet/ }).first().click();
  return errors;
}

test("switching between every cabinet never crashes and the readout names it", async ({ page }) => {
  const errors = await openStudio(page);
  for (const cab of ["Aria 2×12", "Satchel 1×12", "Monolith 4×12", "Aria 2×12"]) {
    await page.getByRole("radio", { name: new RegExp(cab) }).click();
    await expect(page.getByRole("radio", { name: new RegExp(cab) })).toHaveAttribute("aria-checked", "true");
  }
  await page.getByRole("switch", { name: "Cabinet" }).click();
  await expect(page.locator(".studio-readout")).toHaveText("CABINET OFF");
  expect(errors).toEqual([]);
  await expect(page.getByText("Something went wrong")).toHaveCount(0);
});

test("unsaved studio work asks before a link or Back takes it away", async ({ page }) => {
  await openStudio(page);
  await page.getByRole("radio", { name: /Aria 2×12/ }).click();
  await expect(page.getByText("Unsaved", { exact: true })).toBeVisible();

  // Back: keep editing stays put with the work intact.
  await page.goBack();
  const dialog = page.getByRole("dialog", { name: "Unsaved changes" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Keep editing" }).click();
  await expect(page).toHaveURL(/\/studio/);
  await expect(page.getByRole("radio", { name: /Aria 2×12/ })).toHaveAttribute("aria-checked", "true");

  // A link (the side rail on desktop, the bottom bar on phones): discard leaves.
  await page.getByRole("link", { name: "Discover", exact: true }).first().click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Discard changes" }).click();
  await expect(page).toHaveURL(/\/explore/);
});

test("nothing unsaved means no prompt", async ({ page }) => {
  await openStudio(page);
  await page.goBack();
  await expect(page.getByRole("dialog", { name: "Unsaved changes" })).toHaveCount(0);
  await expect(page).toHaveURL(/\/feed/);
});

const presetPicker = (page: Page) => page.getByRole("combobox", { name: /^Preset/ });
const picked = (page: Page) => presetPicker(page).evaluate((s: HTMLSelectElement) => s.selectedOptions[0].textContent);

test("browsing factory sounds never asks; changing one does", async ({ page }) => {
  const errors = await openStudio(page);
  const presets = presetPicker(page);
  const dialog = page.getByRole("dialog", { name: "Unsaved changes" });
  for (const name of ["Lumen · Glass clean", "Juniper · Cranked tweed", "Basalt · Fuzz wall"]) {
    await presets.selectOption({ label: name });
    await expect(page.getByRole("button", { name: new RegExp(`^Amp: ${name.split(" ")[0]}`) })).toBeVisible();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByText("Unsaved", { exact: true })).toHaveCount(0);
  }
  await page.getByRole("button", { name: /^Amp:/ }).click();
  await page.getByRole("slider", { name: "Master" }).press("Home");
  await expect(page.getByText("Unsaved", { exact: true })).toBeVisible();
  await presets.selectOption({ label: "Lumen · Glass clean" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Keep editing" }).click();
  expect(await picked(page)).toBe("Basalt · Fuzz wall");
  expect(errors).toEqual([]);
});

test("the preset shown is the one playing: after undo and redo, on each compare side, and over an imported file", async ({ page }) => {
  const errors = await openStudio(page);
  const presets = presetPicker(page);
  const amp = page.getByRole("button", { name: /^Amp:/ });
  const showing = async (name: string) => {
    await expect(amp).toHaveAccessibleName(new RegExp(name.split(" ")[0]));
    expect(await picked(page)).toBe(name);
  };
  const [juniper, basalt] = ["Juniper · Cranked tweed", "Basalt · Fuzz wall"];
  await presets.selectOption({ label: juniper });
  await presets.selectOption({ label: basalt });
  await page.getByRole("button", { name: /^Undo/ }).click();
  await showing(juniper);
  await page.getByRole("button", { name: /^Redo/ }).click();
  await showing(basalt);

  const side = (s: string) => page.getByRole("group", { name: "Compare" }).getByRole("button", { name: s });
  await side("B").click();
  await presets.selectOption({ label: juniper });
  await side("A").click();
  await showing(basalt);
  await side("B").click();
  await showing(juniper);

  await page.locator("input[type=file][accept*=json]").setInputFiles({ name: "friend.resoniq.json", mimeType: "application/json", buffer: Buffer.from(presetFile("From a friend", defaultPatch("prism"))) });
  await expect(amp).toHaveAccessibleName(/Prism/);
  expect(await picked(page)).toBe("New sound");
  expect(errors).toEqual([]);
});

test("a saved tone: factory sounds can be tried over it and it comes back; its link survives a blocked clipboard", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "share", { value: undefined }); // Phones offer their share sheet first.
    navigator.clipboard.writeText = () => Promise.reject(new DOMException("denied", "NotAllowedError"));
  });
  await signUp(page, "browse");
  try {
    await page.goto("/studio");
    const presets = presetPicker(page);
    await presets.selectOption({ label: "Juniper · Cranked tweed" });
    await page.getByRole("button", { name: "Save as…" }).click();
    await page.getByRole("dialog").getByLabel("Name").fill("Mine");
    await page.getByRole("dialog").getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByText("Saved", { exact: true })).toBeVisible();
    const id = new URL(page.url()).searchParams.get("tone");
    const amp = page.getByRole("button", { name: /^Amp:/ });

    await presets.selectOption({ label: "Lumen · Glass clean" });
    await expect(amp).toHaveAccessibleName(/Lumen/);
    expect(await picked(page)).toBe("Lumen · Glass clean");
    await presets.selectOption({ label: "Atlas · Spring-soaked clean" });
    await expect(amp).toHaveAccessibleName(/Atlas/);
    expect(await picked(page)).toBe("Atlas · Spring-soaked clean");
    // It isn't what's stored, so it can still be saved into the tone.
    await expect(page.getByRole("button", { name: "Save", exact: true })).toBeEnabled();
    await presets.selectOption({ label: "Mine" });
    await expect(amp).toHaveAccessibleName(/Juniper/);
    expect(await picked(page)).toBe("Mine");
    await expect(page.getByText("Saved", { exact: true })).toBeVisible();

    // Once a factory sound is saved into it, it's Mine, even after a change.
    await presets.selectOption({ label: "Lumen · Glass clean" });
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByText("Saved", { exact: true })).toBeVisible();
    await amp.click();
    await page.getByRole("slider", { name: "Master" }).press("Home");
    await expect(page.getByText("Unsaved", { exact: true })).toBeVisible();
    expect(await picked(page)).toBe("Mine");

    await page.getByRole("button", { name: "Preset actions" }).click();
    await page.getByRole("menuitem", { name: /^Share/ }).click();
    await page.getByRole("radio", { name: "unlisted" }).click();
    await page.getByRole("button", { name: "Copy link" }).click();
    await expect(page.getByText(new RegExp(`The link is .*/t/${id}`))).toBeAttached();
  } finally {
    await deleteAccount(page);
  }
});

// ── Amp Studio 2.0: real audio, the pedalboard, the library and preset files ──

/** The loudest output peak the meter shows over a while (it holds peaks for ~0.9 s). */
async function outputPeak(page: Page, ms = 2500) {
  const peak = page.locator("[data-meter=Out] [data-peak]");
  let max = -100;
  for (let t = 0; t < ms; t += 150) {
    const n = Number((await peak.textContent())?.replace("−", "-"));
    if (Number.isFinite(n)) max = Math.max(max, n);
    await page.waitForTimeout(150);
  }
  return max;
}

test("the controls change what you hear: master down lowers the measured output", async ({ page }) => {
  const errors = await openStudio(page);
  await page.getByRole("button", { name: /^Amp:/ }).click();
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await expect(page.getByRole("button", { name: "Stop" })).toBeVisible();
  const loud = await outputPeak(page);
  expect(loud).toBeGreaterThan(-40);
  const master = page.getByRole("slider", { name: "Master" });
  await master.focus();
  await master.press("Home");
  await expect(master).toHaveAttribute("aria-valuenow", "0");
  // Let the meter's peak hold (~0.9 s) let go of the louder level first.
  await page.waitForTimeout(1500);
  const quiet = await outputPeak(page);
  expect(quiet).toBeLessThan(loud - 6);
  await page.getByRole("button", { name: "Stop" }).click();
  expect(errors).toEqual([]);
});

test("every amp in the library loads its panel without errors", async ({ page }) => {
  const errors = await openStudio(page);
  await page.getByRole("button", { name: /^Amp:/ }).click();
  const amps = page.getByRole("radiogroup", { name: "Amp" }).getByRole("radio");
  const count = await amps.count();
  expect(count).toBeGreaterThanOrEqual(10);
  for (let i = 0; i < count; i++) {
    await amps.nth(i).click();
    await expect(amps.nth(i)).toHaveAttribute("aria-checked", "true");
    await expect(page.getByRole("slider").first()).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test("pedals: add from the library, bypass, move across the amp by keyboard and by dragging, undo", async ({ page }) => {
  const errors = await openStudio(page);
  await page.getByRole("button", { name: "Add pedal" }).first().click();
  await page.getByRole("dialog", { name: "Add a pedal" }).getByRole("button", { name: /Moth Fuzz/ }).click();
  await expect(page.getByRole("button", { name: /^Edit Moth Fuzz/ })).toBeVisible();
  await page.getByRole("button", { name: "Add pedal" }).first().click();
  await page.getByRole("dialog", { name: "Add a pedal" }).getByRole("button", { name: /Echo Room/ }).click();

  // Bypass from the board's footswitch.
  const fuzzSwitch = page.getByRole("switch", { name: /^Moth Fuzz/ }).first();
  await fuzzSwitch.click();
  await expect(fuzzSwitch).toHaveAttribute("aria-checked", "false");

  // Keyboard: one step right crosses the amp.
  const handle = page.getByRole("button", { name: "Move Moth Fuzz" });
  await handle.focus();
  await handle.press("ArrowRight");
  await expect(page.getByText(/Moth Fuzz: after the cabinet/)).toBeAttached();

  // Drag the delay to the far left, in front of everything.
  const delay = page.getByRole("button", { name: "Move Echo Room" });
  await delay.hover(); // Scrolls it clear of the sticky top bar, which a raw mouse move would hit instead.
  const from = (await delay.boundingBox())!;
  const amp = (await page.getByRole("button", { name: /^Amp:/ }).boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  for (let x = from.x; x > amp.x - 80; x -= 20) await page.mouse.move(x, from.y + 4);
  await page.mouse.up();
  await expect(page.getByText(/Echo Room: before the amp/)).toBeAttached();

  await page.keyboard.press(process.platform === "darwin" ? "Meta+z" : "Control+z");
  await expect(page.getByText("Unsaved", { exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test("a pedal lands where it is dropped, even if the screen hasn't redrawn since the last move", async ({ page }) => {
  await openStudio(page);
  for (const pedal of [/Moth Fuzz/, /Echo Room/]) {
    await page.getByRole("button", { name: "Add pedal" }).first().click();
    await page.getByRole("dialog", { name: "Add a pedal" }).getByRole("button", { name: pedal }).click();
  }
  const handle = page.getByRole("button", { name: "Move Echo Room" });
  await handle.hover();
  await page.mouse.down();
  // Move and release in one task, so React can't render between them.
  await handle.evaluate((el) => {
    for (const type of ["pointermove", "pointerup"]) el.dispatchEvent(new PointerEvent(type, { bubbles: true, clientX: -2000 }));
  });
  await page.mouse.up();
  await expect(page.getByText(/Echo Room: before the amp, 1 of 2/)).toBeAttached();
});

test("cabinet: speaker, mic and mic placement are real controls", async ({ page }) => {
  const errors = await openStudio(page);
  await page.getByRole("radio", { name: /Ceramic 70 W/ }).click();
  await expect(page.locator(".studio-readout")).toHaveText("SPEAKER CERAMIC 70 W");
  await page.getByRole("radio", { name: "Ribbon" }).click();
  await expect(page.getByRole("radio", { name: "Ribbon" })).toHaveAttribute("aria-checked", "true");
  const mic = page.getByRole("slider", { name: "Mic position on the speaker" });
  await mic.focus();
  await mic.press("End");
  await mic.press("ArrowRight");
  await expect(mic).toHaveAttribute("aria-valuenow", "10");
  expect(errors).toEqual([]);
});

test("preset files: export, import, and a readable refusal for junk", async ({ page }, info) => {
  const errors = await openStudio(page);
  await page.getByRole("radio", { name: /Bastion 2×12/ }).click();
  await page.getByRole("button", { name: "Preset actions" }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("menuitem", { name: "Export preset file" }).click();
  const file = info.outputPath("sound.resoniq.json");
  await (await download).saveAs(file);

  await page.getByRole("radio", { name: /Satchel 1×12/ }).click();
  await page.getByRole("button", { name: "Preset actions" }).click();
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("menuitem", { name: "Import preset file…" }).click();
  await (await chooser).setFiles(file);
  // Importing replaces unsaved work, so it asks first.
  await page.getByRole("dialog", { name: "Unsaved changes" }).getByRole("button", { name: "Discard changes" }).click();
  await expect(page.getByText(/^Loaded “New sound”/)).toBeVisible();
  await expect(page.getByRole("radio", { name: /Bastion 2×12/ })).toHaveAttribute("aria-checked", "true");

  await page.getByRole("button", { name: "Preset actions" }).click();
  const chooser2 = page.waitForEvent("filechooser");
  await page.getByRole("menuitem", { name: "Import preset file…" }).click();
  await (await chooser2).setFiles({ name: "junk.json", mimeType: "application/json", buffer: Buffer.from("{\"hello\":1}") });
  await expect(page.getByText("That file isn't a Resoniq studio preset.")).toBeVisible();
  expect(errors).toEqual([]);
});
