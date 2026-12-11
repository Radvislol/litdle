// Nothing spills sideways, on a small phone or on a desktop board full of long words.
import { test, expect, open, wrongPeople, guess } from "./helpers.mjs";

const overflow = page => page.evaluate(() => document.documentElement.scrollWidth > innerWidth);

test("tiles with the longest roles and places don't overflow", async ({ page }) => {
  await open(page);
  const longest = await page.evaluate(() => PEOPLE
    .map(p => [p.name, p.roles.length * 10 + Math.max(...String(p.place).split(" ").map(w => w.length))])
    .sort((a, b) => b[1] - a[1]).slice(0, 8).map(x => x[0]));
  for (const name of longest) await guess(page, name);
  const spilled = await page.evaluate(() => [...document.querySelectorAll("#rows .cell")]
    .filter(c => c.scrollWidth > c.clientWidth + 1).map(c => c.textContent));
  expect(spilled).toEqual([]);
});
