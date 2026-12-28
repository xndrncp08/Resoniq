import { expect, test, type Page } from "@playwright/test";
import { deleteAccount, signUp } from "./account";
import { collectErrors } from "./errors";

/** The server turns down this method on this path until the returned function is called. */
async function refuse(page: Page, path: string, method: string) {
  await page.route(path, (r) => (r.request().method() === method ? r.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: "Resoniq is busy. Try again." }) }) : r.continue()));
  return () => page.unroute(path);
}
const busy = (page: Page) => page.getByRole("alert").filter({ hasText: "Resoniq is busy" });

test("deleting or leaving something says so when it doesn't go through, and works on the next try", async ({ page }) => {
  const errors = collectErrors(page);
  await signUp(page, "refused");
  try {
    const { riff } = await (await page.request.post("/api/riffs", { data: { title: "Refused riff" } })).json();
    const { projectId } = await (await page.request.post(`/api/riffs/${riff.id}/project`)).json();
    await page.request.post(`/api/conversations/${projectId}/messages`, { data: { body: "Take this back" } });

    await page.goto(`/messages/${projectId}`);
    await page.waitForLoadState("networkidle");
    let allow = await refuse(page, "**/api/messages/*", "DELETE");
    const bin = page.getByRole("button", { name: "Delete message" });
    await bin.click();
    await expect(busy(page)).toBeVisible();
    await expect(page.getByText("Take this back")).toBeVisible();
    await allow();
    await bin.click();
    await expect(page.getByText("Take this back")).toHaveCount(0);
    await expect(busy(page)).toHaveCount(0);

    allow = await refuse(page, "**/api/conversations/*/members", "DELETE");
    const leave = page.getByRole("button", { name: /^Leave / });
    await leave.click();
    await expect(busy(page)).toBeVisible();
    await allow();
    await leave.click();
    await expect(page).toHaveURL(/\/messages\?view=projects/);

    await page.goto(`/riffs/${riff.id}`);
    await page.waitForLoadState("networkidle");
    allow = await refuse(page, "**/api/riffs/*", "DELETE");
    await page.getByRole("button", { name: "Delete riff" }).click();
    await page.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(busy(page)).toBeVisible();
    await allow();
    await page.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(page).toHaveURL(/\/riffs$/);

    const { canvas } = await (await page.request.post("/api/canvases", { data: { title: "Refused song" } })).json();
    await page.goto(`/write/${canvas.id}`);
    await page.waitForLoadState("networkidle");
    allow = await refuse(page, `**/api/canvases/${canvas.id}`, "DELETE");
    await page.getByRole("button", { name: "Write together" }).click();
    await page.getByRole("button", { name: "Delete song" }).click();
    await page.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(busy(page)).toBeVisible();
    await allow();
    await page.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(page).toHaveURL(/\/write$/);
    expect(errors).toEqual([]);
  } finally {
    await deleteAccount(page);
  }
});

test("blocking someone never looks done when it isn't", async ({ page, browser }) => {
  const errors = collectErrors(page);
  const other = await (await browser.newContext()).newPage();
  await signUp(page, "blocker");
  await signUp(other, "blocked");
  try {
    const { profile } = await (await other.request.get("/api/me")).json();
    await page.goto(`/u/${profile.handle}`);
    await page.waitForLoadState("networkidle");
    let allow = await refuse(page, "**/api/users/*/block", "PUT");
    const block = page.getByRole("button", { name: `Block @${profile.handle}`, exact: true });
    await block.click();
    await expect(busy(page)).toContainText("isn't blocked");
    await allow();
    await block.click();
    await expect(page.getByRole("button", { name: `Unblock @${profile.handle}` })).toBeVisible();
    await expect(busy(page)).toHaveCount(0);

    await page.goto("/settings");
    await page.waitForLoadState("networkidle");
    allow = await refuse(page, "**/api/users/*/block", "DELETE");
    const unblock = page.getByRole("button", { name: "Unblock", exact: true });
    await unblock.click();
    await expect(busy(page)).toBeVisible();
    await expect(unblock).toBeVisible();
    await allow();
    await unblock.click();
    await expect(unblock).toHaveCount(0);
    expect(errors).toEqual([]);
  } finally {
    await deleteAccount(page);
    await deleteAccount(other);
    await other.context().close();
  }
});
