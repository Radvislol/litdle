// Settings, the share picture, and offline play.
import { test, expect, open, answer, wrongPeople, guess } from "./helpers.mjs";

test("the colour-blind palette and theme are applied, kept and used in shared text", async ({ page, context }) => {
  await open(page);
  await page.locator("#btn-settings").click();
  await page.locator("[data-setting=palette] [data-v=contrast]").click();
  await page.locator("[data-setting=theme] [data-v=dark]").click();
  await page.keyboard.press("Escape");
  const root = page.locator("html");
  await expect(root).toHaveAttribute("data-palette", "contrast");
  await expect(root).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(root).toHaveAttribute("data-palette", "contrast");
  await expect(root).toHaveAttribute("data-theme", "dark");

  await guess(page, (await answer(page, "classic")).name);
  await expect(page.locator("#rows .cell.ok .sr").first()).toHaveText(": sutampa");
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.locator("#share").click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("🟧🟧🟧🟧🟧🟧");
});

test("the share picture is a PNG at least 1080 px square", async ({ page }) => {
  await open(page);
  for (const p of await wrongPeople(page, 3)) await guess(page, p.name);
  await guess(page, (await answer(page, "classic")).name);
  const [download] = await Promise.all([page.waitForEvent("download"), page.locator("#share-img").click()]);
  expect(download.suggestedFilename()).toMatch(/^litdle-classic-\d+\.png$/);
  const size = await page.evaluate(async url => {
    const img = new Image(); img.src = url; await img.decode(); return [img.width, img.height];
  }, "data:image/png;base64," + (await download.createReadStream().then(async s => { const c = []; for await (const x of s) c.push(x); return Buffer.concat(c); })).toString("base64"));
  expect(size[0]).toBe(1080);
  expect(size[1]).toBeGreaterThanOrEqual(1080);
});

test("after one visit the game opens and plays offline", async ({ page, context }) => {
  await open(page);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload(); // now the worker controls the page
  await expect.poll(() => page.evaluate(async () => {
    const keys = await (await caches.open((await caches.keys())[0])).keys();
    return keys.filter(r => /img\/Q/.test(r.url)).length;
  }), { timeout: 30_000 }).toBeGreaterThan(200);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator(".tab")).toHaveCount(6);
  await page.locator(".tab[data-mode=photo]").click();
  const t = await answer(page, "photo");
  await guess(page, t.name);
  await expect(page.locator("#win .who img")).toBeVisible();
  await context.setOffline(false);
});
