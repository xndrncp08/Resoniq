import { expect, test } from "@playwright/test";
import { deleteAccount, signUp } from "./account";
import { collectErrors } from "./errors";

/** The daily loop end to end: work a passage up, find it again from Today and the search box, and see it on the setlist. Needs sign-ups enabled. */
test("practice remembers where you got to and Today leads back to it", async ({ page, isMobile }) => {
  const errors = collectErrors(page);
  await signUp(page, "daily");
  try {
    await page.goto("/feed");
    await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();
    await page.getByRole("link", { name: "Work a passage up to speed" }).click();
    await page.getByLabel("What are you working up?").fill("Harbour Lights solo");
    await page.getByLabel("Target BPM").fill("100");
    await page.getByRole("button", { name: "Add passage" }).click();

    // Straight onto the metronome at 70% of the target, with the click running.
    const tempo = page.getByLabel("Tempo in BPM");
    await expect(page.getByRole("group", { name: "Practising Harbour Lights solo" })).toBeVisible();
    await expect(tempo).toHaveValue("70");
    await expect(page.getByRole("button", { name: "Stop metronome" })).toBeVisible();
    await page.getByRole("button", { name: "Clean", exact: true }).click();
    await expect(tempo).toHaveValue("74");
    await expect(page.getByText("Clean at 70. Now 74.")).toBeVisible();
    await page.getByRole("button", { name: "Not yet" }).click();
    await expect(tempo).toHaveValue("74");
    await expect(page.getByText("Again at 74.")).toBeVisible();
    await page.getByRole("button", { name: "Not yet" }).click();
    await expect(tempo).toHaveValue("70");
    await page.getByRole("button", { name: "Undo last take, 74 BPM" }).click();
    await expect(tempo).toHaveValue("74");
    await expect(page.getByText("2 takes on 1 day in the last week")).toBeVisible();
    // Leaving mustn't outrun the last write.
    await page.waitForLoadState("networkidle");

    await page.goto("/feed");
    await page.getByRole("link", { name: "Harbour Lights solo" }).click();
    await expect(page.getByRole("group", { name: "Practising Harbour Lights solo" })).toBeVisible();
    await expect(tempo).toHaveValue("74");

    // A song in a setlist knows about the passages worked up for it.
    await page.goto("/gigs");
    await page.getByPlaceholder("Friday at The Lantern").fill("E2E night");
    await page.getByRole("button", { name: "Create" }).click();
    await page.getByRole("button", { name: "Add song" }).click();
    await page.getByRole("textbox", { name: "Song 1 title" }).fill("Harbour Lights");
    if (!isMobile) await expect(page.getByText("Still climbing")).toBeVisible();
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Saved", { exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Practise it" })).toHaveAttribute("href", "/practice?work=Harbour+Lights");

    // Type to find it from anywhere; phones get the same box on the search page.
    if (isMobile) await page.goto("/search"); else await page.keyboard.press("ControlOrMeta+k");
    const box = page.getByRole("combobox", { name: "Search Resoniq" }).last();
    await box.fill("harbour");
    await expect(page.getByRole("option", { name: /Harbour Lights solo/ })).toBeVisible();
    await box.press("ArrowDown");
    await box.press("Enter");
    await expect(page).toHaveURL(/\/practice\?passage=/);
    expect(errors).toEqual([]);
  } finally {
    await deleteAccount(page);
  }
});

test("the sound map lines tones up by how they sound and keeps the spot in the address", async ({ page }) => {
  await page.goto("/tones");
  await expect(page.getByRole("heading", { name: "Find a sound" })).toBeVisible();
  await page.getByRole("button", { name: "High gain" }).click();
  await expect(page).toHaveURL(/sound=88%2C50/);
  await expect(page.getByRole("heading", { name: /^High gain/ })).toBeVisible();
  await page.getByLabel("Drive").press("Home");
  await expect(page).toHaveURL(/sound=0%2C50/);
  await expect(page.getByRole("heading", { name: /^Clean/ })).toBeVisible();
  await page.getByRole("button", { name: "Clear" }).click();
  await expect(page).not.toHaveURL(/sound=/);
});
