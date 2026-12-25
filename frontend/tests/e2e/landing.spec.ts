import { collectErrors } from "./errors";
import { expect, test } from "@playwright/test";

// Browsers without a graphics card get pictures of the rig; the controls and the sound are the same either way.
test("what you build on the landing page is what the Studio opens", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Reject optional" }).click();

  const strings = page.getByRole("group", { name: "Strings" });
  await strings.getByRole("button", { name: "G, strum G major" }).click();
  await expect(strings.getByRole("button", { name: "Mute strings" })).toBeVisible();
  await strings.getByRole("button", { name: "Play the riff" }).click();
  await expect(strings.getByRole("button", { name: "Stop" })).toBeVisible();

  const fuzz = page.getByRole("button", { name: /Moth Fuzz/ });
  await fuzz.click();
  await expect(fuzz).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("radio", { name: "Atlas 100" }).click();
  await page.getByRole("slider", { name: "Volume" }).fill("7");
  await page.getByRole("radio", { name: "Ribbon" }).click();

  const path = page.getByRole("list", { name: "Your signal path" });
  await expect(path).toContainText("Moth Fuzz, fuzz");
  await expect(path).toContainText("Atlas 100, volume at 7");
  await expect(path).toContainText("ribbon mic");
  await page.getByRole("link", { name: "Open it in the Amp Studio" }).click();

  await expect(page.getByRole("heading", { name: "Amp Studio" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Atlas 100/ }).first()).toBeVisible();
  await expect(page).toHaveURL(/\/studio$/);
  expect(errors).toEqual([]);
});

test("the strings start muted, and the headline split into letters still reads as one", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Unmute strings" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveAccessibleName("This page is plugged in.");
});
