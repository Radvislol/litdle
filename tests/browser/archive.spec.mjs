// The archive: replaying earlier days without touching today's game or the stats.
import { test, expect, open, guess, stored } from "./helpers.mjs";

const DAY = "2026-12-20"; // puzzle #11, so there are ten earlier days

test("an earlier day can be played without changing streaks, stats or today's game", async ({ page, context }) => {
  await open(page, { day: DAY });
  const today = await page.evaluate(() => PEOPLE.find(p => p.id === SCHEDULE.ids[10]));
  const other = await page.evaluate(id => PEOPLE.find(p => p.id !== id && p.id !== SCHEDULE.ids[3]).name, today.id);
  await guess(page, other); // today's game, started
  await page.locator("#open-archive").click();
  await expect(page.locator("#archive li")).toHaveCount(11);
  await expect(page.locator("#archive li").first()).toContainText("Nr. 11");
  await page.locator('#archive button[data-n="3"]').click();
  await expect(page.locator("#status-meta")).toContainText("Archyvas: Nr. 4, gruodžio 13 d.");
  await expect(page.locator("#yesterday")).toHaveText("");

  const past = await page.evaluate(() => PEOPLE.find(p => p.id === SCHEDULE.ids[3]).name);
  await guess(page, past);
  await expect(page.locator("#win")).toBeVisible();
  await expect(page.locator("#win .streak")).toHaveCount(0);
  await expect(page.locator("#cd")).toHaveCount(0);
  await expect(page.locator("#to-older")).toHaveText("Ankstesnis: Nr. 3");
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.locator("#share").click();
  expect((await page.evaluate(() => navigator.clipboard.readText())).split("\n")[0]).toBe("Litdle #4 (archyvas)");
  expect(await stored(page, "stats")).toBeNull();

  await page.locator("#to-today").click();
  await expect(page.locator("#status-meta")).toContainText("Nr. 11, gruodžio 20 d., 1 spėjimas");
  await expect(page.locator("#rows .row")).toHaveCount(1);
  await page.locator("#open-archive").click();
  await expect(page.locator('#archive button[data-n="3"]')).toContainText(`✓ 1 spėjimas: ${past}`);
});

test("the oldest day offers the way back to today", async ({ page }) => {
  await open(page, { day: DAY });
  await page.locator(".tab[data-mode=emoji]").click();
  await page.locator("#open-archive").click();
  await page.locator('#archive button[data-n="0"]').click();
  await guess(page, await page.evaluate(() => PEOPLE.find(p => p.id === SCHEDULE.modes.emoji[0]).name));
  await expect(page.locator("#to-older")).toHaveText("Grįžti į šiandieną");
  await page.locator(".tab[data-mode=classic]").click();
  await expect(page.locator("#status-meta")).not.toContainText("Archyvas");
});
