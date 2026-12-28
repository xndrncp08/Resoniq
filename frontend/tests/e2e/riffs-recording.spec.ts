import { collectErrors } from "./errors";
import { expect, test, type Page } from "@playwright/test";
import { deleteAccount, signUp } from "./account";

// Chrome's fake capture device: a real MediaRecorder recording of a generated tone.
test.use({ permissions: ["microphone"], launchOptions: { args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] } });

type AudioProbe = { created: number; closed: number; doubleClosed: number; failDecode: boolean; liveTracks: () => number };
declare global { interface Window { __audio: AudioProbe } }

/** Counts AudioContexts opened and closed (a second close on the same one is a bug), can make decoding fail, and tracks mic streams. */
async function probeAudio(page: Page) {
  await page.addInitScript(() => {
    const streams: MediaStream[] = [];
    const probe: AudioProbe = { created: 0, closed: 0, doubleClosed: 0, failDecode: false, liveTracks: () => streams.flatMap((s) => s.getTracks()).filter((t) => t.readyState === "live").length };
    window.__audio = probe;
    // A WeakSet rather than a #private field: Playwright's transform of this function has no helper for those in the page.
    const closed = new WeakSet<AudioContext>();
    const Base = window.AudioContext;
    window.AudioContext = class extends Base {
      constructor(...args: ConstructorParameters<typeof AudioContext>) { super(...args); probe.created++; }
      close() {
        if (closed.has(this)) probe.doubleClosed++;
        else probe.closed++;
        closed.add(this);
        return super.close();
      }
      decodeAudioData(...args: Parameters<AudioContext["decodeAudioData"]>) {
        return probe.failDecode ? Promise.reject(new DOMException("Unable to decode audio data", "EncodingError")) : super.decodeAudioData(...args);
      }
    };
    const getUserMedia = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async (c) => { const s = await getUserMedia(c); streams.push(s); return s; };
  });
}
const audio = (page: Page) => page.evaluate(() => ({ created: window.__audio.created, closed: window.__audio.closed, doubleClosed: window.__audio.doubleClosed, liveTracks: window.__audio.liveTracks() }));

async function recordFor(page: Page, ms: number) {
  await page.goto("/riffs");
  await page.getByRole("button", { name: "New riff" }).click();
  await page.getByRole("button", { name: "Record a take" }).click();
  await expect(page.getByRole("button", { name: "Stop" })).toBeVisible();
  await page.waitForTimeout(ms);
}

test.beforeEach(({ browserName }) => test.skip(browserName !== "chromium", "The fake capture device is a Chrome flag; WebKit can't simulate a microphone here."));

test("records a take from the microphone and keeps it, releasing the mic and audio once", async ({ page }) => {
  const errors = collectErrors(page);
  await probeAudio(page);
  await signUp(page, "rec");
  try {
    await recordFor(page, 2500);
    await page.getByRole("button", { name: "Stop" }).click();
    await page.getByRole("button", { name: "Keep take" }).click();
    await expect(page.getByRole("button", { name: "Play First idea" })).toBeVisible();
    // The meter's context and the decoder's context are both closed, each exactly once, and the mic is off.
    expect(await audio(page)).toEqual({ created: 2, closed: 2, doubleClosed: 0, liveTracks: 0 });
    expect(errors).toEqual([]);
    const src = await page.locator("audio").first().getAttribute("src");
    expect((await page.request.get(src!)).headers()["content-type"]).toBe("audio/mp4");
  } finally {
    await deleteAccount(page);
  }
});

test("a take this browser can't decode is still kept, without a duration, and nothing leaks", async ({ page }) => {
  const errors = collectErrors(page);
  await probeAudio(page);
  await signUp(page, "rec-decode");
  try {
    await recordFor(page, 1500);
    await page.getByRole("button", { name: "Stop" }).click();
    await page.evaluate(() => { window.__audio.failDecode = true; });
    await page.getByRole("button", { name: "Keep take" }).click();
    await expect(page.getByRole("button", { name: "Play First idea" })).toBeVisible();
    expect(await audio(page)).toEqual({ created: 2, closed: 2, doubleClosed: 0, liveTracks: 0 });
    const riffId = page.url().split("/riffs/")[1];
    const { riff } = await (await page.request.get(`/api/riffs/${riffId}`)).json();
    expect(riff.allTakes).toEqual([expect.objectContaining({ durationSec: null, peaks: null })]);
    expect(errors).toEqual([]);
  } finally {
    await deleteAccount(page);
  }
});

test("leaving mid-recording asks first, and discarding releases the mic", async ({ page }) => {
  const errors = collectErrors(page);
  await probeAudio(page);
  await signUp(page, "rec-leave");
  try {
    await recordFor(page, 1000);
    await page.getByRole("link", { name: "Discover", exact: true }).first().click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("the recording in progress");
    await dialog.getByRole("button", { name: "Discard changes" }).click();
    await expect(page).toHaveURL(/\/explore/);
    await expect.poll(() => audio(page)).toEqual({ created: 1, closed: 1, doubleClosed: 0, liveTracks: 0 });
    expect(errors).toEqual([]);
  } finally {
    await deleteAccount(page);
  }
});

/** Makes the browser "ask" until the test answers, like a person who hasn't clicked Allow yet. */
async function holdPermission(page: Page) {
  await page.addInitScript(() => {
    const ask = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    const held = window as unknown as { __allow: () => void; __asked: number };
    held.__asked = 0;
    const answer = new Promise<void>((resolve) => { held.__allow = resolve; });
    navigator.mediaDevices.getUserMedia = async (c) => { held.__asked++; await answer; return ask(c); };
  });
}
const allow = (page: Page) => page.evaluate(() => (window as unknown as { __allow: () => void }).__allow());

test("while the browser is asking for the microphone it says so, asks once, and leaving means it never turns on", async ({ page }) => {
  const errors = collectErrors(page);
  await probeAudio(page);
  await holdPermission(page);
  await signUp(page, "rec-ask");
  try {
    await page.goto("/riffs");
    await page.getByRole("button", { name: "New riff" }).click();
    const record = page.getByRole("button", { name: "Record a take" });
    await record.dblclick();
    await expect(page.getByText(/Allow the microphone/)).toBeVisible();
    await expect(record).toBeDisabled();
    expect(await page.evaluate(() => (window as unknown as { __asked: number }).__asked)).toBe(1);

    await page.getByRole("link", { name: "Discover", exact: true }).first().click();
    await expect(page).toHaveURL(/\/explore/);
    await allow(page);
    await page.waitForTimeout(800);
    expect(await audio(page)).toEqual({ created: 0, closed: 0, doubleClosed: 0, liveTracks: 0 });
    expect(errors).toEqual([]);
  } finally {
    await deleteAccount(page);
  }
});

test("an interface unplugged mid-take keeps what was recorded and lets everything go", async ({ page }) => {
  const errors = collectErrors(page);
  await probeAudio(page);
  await page.addInitScript(() => {
    const ask = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async (c) => { const s = await ask(c); (window as unknown as { __mic: MediaStream }).__mic = s; return s; };
  });
  await signUp(page, "rec-unplug");
  try {
    await recordFor(page, 1500);
    // What Chrome does when the device goes away: the track ends, and so does the recording.
    await page.evaluate(() => { const [t] = (window as unknown as { __mic: MediaStream }).__mic.getTracks(); t.stop(); t.dispatchEvent(new Event("ended")); });
    await expect(page.getByRole("button", { name: "Keep take" })).toBeVisible();
    await expect.poll(() => audio(page)).toEqual({ created: 1, closed: 1, doubleClosed: 0, liveTracks: 0 });
    await page.getByRole("button", { name: "Keep take" }).click();
    await expect(page.getByRole("button", { name: "Play First idea" })).toBeVisible();
    expect(errors).toEqual([]);
  } finally {
    await deleteAccount(page);
  }
});

test("if recording can't be set up after all, the microphone goes off again and you can retry", async ({ page }) => {
  const errors = collectErrors(page);
  await probeAudio(page);
  await page.addInitScript(() => {
    const { createMediaStreamSource } = AudioContext.prototype;
    let failed = false;
    AudioContext.prototype.createMediaStreamSource = function (stream) {
      if (failed) return createMediaStreamSource.call(this, stream);
      failed = true;
      throw new DOMException("Different sample rates", "NotSupportedError");
    };
  });
  await signUp(page, "rec-setup");
  try {
    await page.goto("/riffs");
    await page.getByRole("button", { name: "New riff" }).click();
    await page.getByRole("button", { name: "Record a take" }).click();
    await expect(page.getByText(/Recording couldn't start/)).toBeVisible();
    expect(await audio(page)).toEqual({ created: 1, closed: 1, doubleClosed: 0, liveTracks: 0 });
    await page.getByRole("button", { name: "Record a take" }).click();
    await expect(page.getByRole("button", { name: "Stop" })).toBeVisible();
    expect(errors).toEqual([]);
  } finally {
    await deleteAccount(page);
  }
});
