// On a small phone nothing scrolls sideways, in any puzzle or dialog.
import { test, expect, open, wrongPeople, guess, go, menu } from "./helpers.mjs";
import { devices } from "@playwright/test";

const { defaultBrowserType, ...iphone } = devices["iPhone SE"];
test.use(iphone);

const overflow = page => page.evaluate(() => document.documentElement.scrollWidth > innerWidth);

test("no puzzle scrolls sideways", async ({ page }) => {
  await open(page);
  for (const p of await wrongPeople(page, 3)) await guess(page, p.name);
  expect(await overflow(page)).toBe(false);
  for (const mode of ["emoji", "works", "photo", "quote", "endless"]) {
    await go(page, mode);
    if (mode !== "endless") await expect(page.locator(".tab[aria-selected=true]")).toBeInViewport({ ratio: 1 });
    expect(await overflow(page), mode).toBe(false);
  }
  // all five puzzle steps fit across the screen
  for (const tab of await page.locator(".tab").all()) await expect(tab).toBeInViewport({ ratio: 1 });
  await menu(page);
  expect(await overflow(page)).toBe(false);
});
