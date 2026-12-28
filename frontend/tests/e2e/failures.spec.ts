import { collectErrors } from "./errors";
import { expect, test } from "@playwright/test";
import { deleteAccount, signUp } from "./account";
import { defaultPatch } from "@/lib/studio/patch";

/** Two seconds of quiet tone, 16-bit mono. */
function wav(seconds = 2, rate = 8000) {
  const n = seconds * rate, b = Buffer.alloc(44 + n * 2);
  b.write("RIFF", 0); b.writeUInt32LE(36 + n * 2, 4); b.write("WAVE", 8); b.write("fmt ", 12);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write("data", 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin((2 * Math.PI * 440 * i) / rate) * 500), 44 + i * 2);
  return b;
}

test("a recording that won't load says so, and plays once it can", async ({ page }) => {
  const errors = collectErrors(page);
  await signUp(page, "noload");
  try {
    const { riff } = await (await page.request.post("/api/riffs", { data: { title: "Patchy signal" } })).json();
    await page.goto(`/riffs/${riff.id}`);
    await page.waitForLoadState("networkidle");
    for (const label of ["First idea", "Take 2"]) {
      await page.locator("input[type=file]").setInputFiles({ name: "idea.wav", mimeType: "audio/wav", buffer: wav() });
      await expect(page.getByRole("button", { name: `Play ${label}` })).toBeVisible();
    }
    const audio = "**/api/riff-takes/*/audio";
    await page.route(audio, (r) => r.abort());
    const play = page.getByRole("button", { name: "Play First idea" });
    await play.click();
    await expect(page.getByRole("alert").filter({ hasText: "This recording wouldn't load" })).toBeVisible();
    await expect(page.getByText(/This browser can.t play/)).toHaveCount(0);
    await page.unroute(audio);
    await play.click();
    await expect(page.getByRole("button", { name: "Pause First idea" })).toBeVisible();
    await expect(page.getByText("This recording wouldn't load")).toHaveCount(0);

    // Comparing: if one side is missing, the other doesn't carry on by itself.
    await page.getByRole("button", { name: "Pause First idea" }).click();
    const src = await page.locator("audio").first().getAttribute("src");
    await page.route(`**${src}`, (r) => r.abort());
    for (const box of await page.getByRole("checkbox", { name: "A/B" }).all()) await box.check();
    await page.getByRole("button", { name: "Play comparison" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "One of these takes wouldn't load" })).toBeVisible();
    expect(await page.locator("audio").evaluateAll((all) => all.every((a) => (a as HTMLAudioElement).paused))).toBe(true);
    await page.unroute(`**${src}`);
    await page.getByRole("button", { name: "Play comparison" }).click();
    await expect(page.getByRole("button", { name: "Pause comparison" })).toBeVisible();
    expect(errors).toEqual([]);
  } finally {
    await deleteAccount(page);
  }
});

test("a blocked clipboard never fails silently", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "share", { value: undefined });
    navigator.clipboard.writeText = () => Promise.reject(new DOMException("denied", "NotAllowedError"));
  });
  const errors = collectErrors(page);
  await signUp(page, "noclip");
  try {
    const { tone } = await (await page.request.post("/api/tones", { data: { name: "Copy me", visibility: "UNLISTED", data: { version: 2, studio: defaultPatch("lumen") } } })).json();
    await page.goto(`/t/${tone.id}`);
    await page.getByRole("button", { name: "More actions" }).click();
    await page.getByRole("button", { name: "Copy link" }).click();
    await expect(page.getByRole("status").filter({ hasText: new RegExp(`wouldn't copy it. The link is .*/t/${tone.id}`) })).toBeVisible();

    const { post } = await (await page.request.post("/api/posts", { data: { category: "DISCUSSION", title: "Copy me too", body: "Hello" } })).json();
    await page.goto(`/p/${post.id}`);
    const said = page.getByRole("status").filter({ hasText: new RegExp(`wouldn't copy it. The link is .*/p/${post.id}`) });
    await page.getByRole("button", { name: "Share", exact: true }).click();
    await expect(said).toBeVisible();
    await page.reload();
    await page.getByRole("button", { name: "Post options" }).click();
    await page.getByRole("menuitem", { name: "Copy link" }).click();
    await expect(said).toBeVisible();
    expect(errors).toEqual([]);
  } finally {
    await deleteAccount(page);
  }
});

test("a listening room that loses its audio says so, and joining again brings it back", async ({ page }) => {
  await signUp(page, "roomcut");
  try {
    const { riff } = await (await page.request.post("/api/riffs", { data: { title: "Long session" } })).json();
    await page.goto(`/riffs/${riff.id}`);
    await page.waitForLoadState("networkidle");
    await page.locator("input[type=file]").setInputFiles({ name: "idea.wav", mimeType: "audio/wav", buffer: wav(30) });
    await expect(page.getByRole("button", { name: "Play First idea" })).toBeVisible();
    const { projectId } = await (await page.request.post(`/api/riffs/${riff.id}/project`)).json();
    await page.goto(`/messages/${projectId}`);
    const audio = "**/api/riff-takes/*/audio";
    await page.route(audio, (r) => r.abort());
    await page.getByRole("button", { name: "Listen together" }).click();
    await expect(page).toHaveURL(/\/rooms\/[a-z0-9]+$/);
    const lost = page.getByRole("alert").filter({ hasText: "The recording wouldn't load" });
    const join = page.getByRole("button", { name: "Join audio" });
    await expect(lost).toBeVisible();
    await join.click();
    await page.getByRole("button", { name: "Play for everyone" }).click();
    await expect(lost).toBeVisible();
    await expect(join).toBeVisible();

    await page.unroute(audio);
    await join.click();
    await expect.poll(() => page.locator("audio").evaluate((a: HTMLAudioElement) => !a.paused && !a.error && a.currentTime > 0.5)).toBe(true);
    await expect(lost).toHaveCount(0);
    await expect(join).toHaveCount(0);
  } finally {
    await deleteAccount(page);
  }
});

test("a delete that doesn't go through says so and leaves everything in place", async ({ page }) => {
  const errors = collectErrors(page);
  page.on("dialog", (d) => void d.accept());
  await signUp(page, "nodelete");
  try {
    const { post } = await (await page.request.post("/api/posts", { data: { category: "DISCUSSION", title: "Still here", body: "Hello" } })).json();
    await page.request.post(`/api/posts/${post.id}/comments`, { data: { body: "Me too" } });
    await page.goto(`/p/${post.id}`);
    await page.waitForLoadState("networkidle");
    const refuse = (path: string) => page.route(path, (r) => (r.request().method() === "DELETE" ? r.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: "Resoniq is busy. Try again." }) }) : r.continue()));
    const said = page.getByRole("alert").filter({ hasText: "Resoniq is busy" });

    await refuse("**/api/comments/*");
    await page.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(said).toBeVisible();
    await expect(page.getByText("Me too")).toBeVisible();
    await page.unroute("**/api/comments/*");
    await page.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(page.getByText("[deleted]")).toBeVisible();
    await expect(said).toHaveCount(0);

    await refuse(`**/api/posts/${post.id}`);
    await page.getByRole("button", { name: "Post options" }).click();
    await page.getByRole("menuitem", { name: "Delete post" }).click();
    await expect(said).toBeVisible();
    await expect(page.getByRole("heading", { name: "Still here" })).toBeVisible();
    await page.unroute(`**/api/posts/${post.id}`);
    await page.getByRole("button", { name: "Post options" }).click();
    await page.getByRole("menuitem", { name: "Delete post" }).click();
    await expect(page).toHaveURL(/\/feed/);
    expect(errors).toEqual([]);
  } finally {
    await deleteAccount(page);
  }
});
