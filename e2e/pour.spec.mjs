// Runs against `vite dev` + the LOCAL Supabase stack (npm run test:e2e).
import { expect, test } from "@playwright/test";

const readTotal = async (page) => {
  await expect(page.locator("#dorm-total")).toHaveText(/^[\d,]+$/);
  return Number((await page.locator("#dorm-total").textContent()).replaceAll(",", ""));
};

test("a desktop pour counts once, shows live elsewhere, survives a reload and reaches the leaderboard", async ({ page, browser }) => {
  const name = `e2e-${crypto.randomUUID().slice(0, 8)}`;
  const watcher = await (await browser.newContext()).newPage();
  await watcher.goto("/");
  await page.goto("/");
  const before = await readTotal(page);

  await page.getByRole("button", { name: "Add a beer" }).click();
  await page.getByRole("textbox").fill(name);
  await page.getByRole("button", { name: "Start pouring" }).click();
  await page.getByRole("button", { name: "Enable phone tilt" }).click();
  await page.locator("#tilt-control").fill("100");
  await expect(page.locator("#pour-status")).toHaveText("Beer added");
  await expect(page.locator("#pour-personal-total")).toHaveText("1");

  // The other visitor's page updates through Realtime, without a reload.
  await expect.poll(() => readTotal(watcher)).toBe(before + 1);

  await page.reload();
  await expect.poll(() => readTotal(page)).toBe(before + 1);
  await expect(page.locator("#overview-personal-total")).toHaveText("1");

  await page.getByRole("button", { name: "Leaders" }).click();
  const row = page.locator(".leader.is-you");
  await expect(row.locator(".leader-name")).toHaveText(`${name} (you)`);
  await expect(row.locator(".leader-beers")).toHaveText("1");
});
