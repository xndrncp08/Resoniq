import { collectErrors } from "./errors";
import { expect, test, type Page } from "@playwright/test";

// Chrome's pretend interface, which plays a beep once a second. What the engine does with sound is covered in tests/audio.
test.use({ launchOptions: { args: ["--disable-audio-output", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] } });

const consent = (choice: string) => async (page: Page) => {
  const button = page.getByRole("button", { name: choice });
  await button.first().click();
  await expect(button).toHaveCount(0);
};

async function openStudio(page: Page, choose = consent("Reject optional")) {
  const errors = collectErrors(page);
  await page.goto("/feed");
  await choose(page);
  await page.goto("/studio");
  await expect(page.getByRole("heading", { name: "Amp Studio" })).toBeVisible();
  const setup = page.getByRole("button", { name: "Source and levels" });
  if (await setup.isVisible()) await setup.click();
  return errors;
}
const desk = (page: Page) => page.getByRole("region", { name: "Transport" });

/** Keeps hold of every input the page opens, so a test can pull the cable out. */
async function holdInputs(page: Page) {
  await page.addInitScript(() => {
    const held: MediaStreamTrack[] = [];
    Object.assign(window, { held });
    const open = MediaDevices.prototype.getUserMedia;
    MediaDevices.prototype.getUserMedia = async function (c) { const s = await open.call(this, c); held.push(...s.getAudioTracks()); return s; };
  });
}
const tracks = (page: Page) => page.evaluate(() => (window as unknown as { held: MediaStreamTrack[] }).held.map((t) => t.readyState));

test("loudness matching is on to begin with, never marks the tone as changed, and is remembered", async ({ page }) => {
  const errors = await openStudio(page, consent("Accept all"));
  const match = desk(page).getByRole("switch", { name: "Match" });
  await expect(match).toHaveAttribute("aria-checked", "true");
  await desk(page).getByRole("button", { name: "Play", exact: true }).click();
  await expect(desk(page).getByRole("button", { name: "Stop" })).toBeVisible();
  await match.click();
  await expect(match).toHaveAttribute("aria-checked", "false");
  await expect(page.getByText("Unsaved", { exact: true })).toHaveCount(0);
  await page.reload();
  const setup = page.getByRole("button", { name: "Source and levels" });
  if (await setup.isVisible()) await setup.click();
  await expect(match).toHaveAttribute("aria-checked", "false");
  expect(errors).toEqual([]);
});

test.describe("live input", () => {
  test("plays, names the interface, offers its inputs, and lets go of it on Stop", async ({ page, context, browserName }) => {
    test.skip(browserName !== "chromium", "The pretend interface is a Chrome flag.");
    await context.grantPermissions(["microphone"]);
    await holdInputs(page);
    const errors = await openStudio(page);
    await desk(page).getByRole("radio", { name: "Live input" }).click();
    await desk(page).getByRole("button", { name: "Play live" }).click();
    await expect(desk(page).getByRole("status")).toContainText(/Live from .*Fake.*ms.*headphones/);
    const device = desk(page).getByLabel("Input device");
    await expect(device.getByRole("option", { name: /Fake Audio Input 2/ })).toHaveCount(1);

    // Changing the input while playing carries straight on with the new one.
    await device.selectOption({ label: "Fake Audio Input 2" });
    await expect(desk(page).getByRole("status")).toContainText("Live from Fake Audio Input 2");
    await expect.poll(() => tracks(page)).toEqual(["ended", "live"]);

    const channel = desk(page).getByLabel("Which input your guitar is in");
    if (await channel.count()) await channel.selectOption({ label: "Input 1" });

    const output = desk(page).getByLabel("Hear it through");
    await output.selectOption({ index: 1 });
    await expect(output).not.toHaveValue("");
    await expect(desk(page).getByRole("button", { name: "Stop" })).toBeVisible();

    await desk(page).getByRole("button", { name: "Stop" }).click();
    await expect.poll(() => tracks(page)).toEqual(["ended", "ended"]);
    expect(errors).toEqual([]);
  });

  test("says so when the interface is unplugged, and can start again", async ({ page, context, browserName }) => {
    test.skip(browserName !== "chromium", "The pretend interface is a Chrome flag.");
    await context.grantPermissions(["microphone"]);
    await holdInputs(page);
    await openStudio(page);
    await desk(page).getByRole("radio", { name: "Live input" }).click();
    await desk(page).getByRole("button", { name: "Play live" }).click();
    await expect(desk(page).getByRole("button", { name: "Stop" })).toBeVisible();
    await page.evaluate(() => (window as unknown as { held: MediaStreamTrack[] }).held[0].dispatchEvent(new Event("ended")));
    await expect(desk(page).getByRole("status")).toContainText("Your audio input was disconnected");
    await desk(page).getByRole("button", { name: "Play live" }).click();
    await expect(desk(page).getByRole("button", { name: "Stop" })).toBeVisible();
  });

  test("explains a problem opening the input, and what to do", async ({ page }) => {
    await openStudio(page);
    await desk(page).getByRole("radio", { name: "Live input" }).click();
    for (const [name, says] of [["NotAllowedError", "isn't allowed to use an audio input"], ["NotReadableError", "That input is busy"], ["NotFoundError", "No audio input was found"]]) {
      await page.evaluate((name) => { MediaDevices.prototype.getUserMedia = () => Promise.reject(new DOMException("", name)); }, name);
      await desk(page).getByRole("button", { name: "Play live" }).click();
      await expect(desk(page).getByRole("status")).toContainText(says);
    }
  });
});

test("a file that isn't audio is refused kindly, and the riff still plays after it", async ({ page }) => {
  await openStudio(page);
  await desk(page).getByRole("radio", { name: "Your file" }).click();
  await desk(page).getByLabel("Audio file").setInputFiles({ name: "take.wav", mimeType: "audio/wav", buffer: Buffer.from("not a recording") });
  await desk(page).getByRole("button", { name: "Play", exact: true }).click();
  await expect(desk(page).getByRole("status")).toContainText("couldn't be decoded");
  await desk(page).getByRole("radio", { name: "Demo riff" }).click();
  await desk(page).getByRole("button", { name: "Play", exact: true }).click();
  await expect(desk(page).getByRole("button", { name: "Stop" })).toBeVisible();
});
