// On a small phone nothing scrolls sideways, in any puzzle or dialog.
import { test, expect, open, wrongPeople, guess } from "./helpers.mjs";
import { devices } from "@playwright/test";

const { defaultBrowserType, ...iphone } = devices["iPhone SE"];
test.use(iphone);

const overflow = page => page.evaluate(() => document.documentElement.scrollWidth > innerWidth);

test("no puzzle scrolls sideways", async ({ page }) => {
  await open(page);
  for (const p of await wrongPeople(page, 3)) await guess(page, p.name);
  expect(await overflow(page)).toBe(false);
  for (const mode of ["emoji", "works", "photo", "quote", "endless"]) {
    await page.locator(`.tab[data-mode=${mode}]`).click();
    await expect(page.locator(".tab[aria-selected=true]")).toBeInViewport({ ratio: 1 });
    expect(await overflow(page), mode).toBe(false);
  }
  await page.locator("#btn-settings").click();
  expect(await overflow(page)).toBe(false);
});
