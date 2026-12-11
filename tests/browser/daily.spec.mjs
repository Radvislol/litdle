// The five daily puzzles: guessing, hints, winning, ticks, sharing.
import { test, expect, open, answer, wrongPeople, guess, stored } from "./helpers.mjs";

test("classic: tiles for each guess, hints unlock, a win is saved and shared", async ({ page, context }) => {
  await open(page);
  const t = await answer(page, "classic");
  const wrong = await wrongPeople(page, 4);
  for (const p of wrong) await guess(page, p.name);
  await expect(page.locator("#rows .row")).toHaveCount(4);
  await expect(page.locator("#rows .row").first().locator(".cell")).toHaveCount(7);
  await expect(page.locator(".hint[data-hint=clue]")).toBeEnabled();
  await expect(page.locator(".hint[data-hint=initials]")).toBeDisabled();
  await page.locator(".hint[data-hint=clue]").click();
  await expect(page.locator("#hint-text")).toHaveText(t.clue);

  await guess(page, t.name);
  await expect(page.locator("#win")).toBeVisible();
  await expect(page.locator("#win h2")).toHaveText("Atspėjai per 5 spėjimus.");
  await expect(page.locator('.tab[data-mode=classic] .tick')).toBeVisible();
  const stats = await stored(page, "stats");
  expect(stats.won).toBe(1);
  expect(stats.dist["5"]).toBe(1);

  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.locator("#share").click();
  const text = await page.evaluate(() => navigator.clipboard.readText());
  const lines = text.split("\n");
  expect(lines[0]).toMatch(/^Litdle #\d+$/);
  expect(lines[1]).toBe("Atspėjau per 5 spėjimus");
  expect(lines.slice(3, 8).every(l => /^[🟩🟨⬜⬆️⬇️]+$/u.test(l))).toBe(true);
  expect(lines[7]).toBe("🟩".repeat(6));
  expect(text).not.toContain(t.name.split(" ").pop());

  // a reload keeps the finished game
  await page.reload();
  await expect(page.locator("#win")).toBeVisible();
  await expect(page.locator("#guess-form")).toBeHidden();
});

for (const [mode, selector] of [["emoji", ".emoji-slot:not(.hidden)"], ["works", ".works li:not(.hidden)"], ["quote", ".quotes blockquote"]]) {
  test(`${mode}: one clue at first, one more per miss, then a win`, async ({ page }) => {
    await open(page);
    await page.locator(`.tab[data-mode=${mode}]`).click();
    const t = await answer(page, mode);
    await expect(page.locator(selector)).toHaveCount(1);
    const wrong = await wrongPeople(page, 2);
    await guess(page, wrong[0].name);
    await expect(page.locator(selector)).toHaveCount(2);
    await guess(page, wrong[1].name);
    await expect(page.locator(".tries .try")).toHaveCount(2);
    await guess(page, t.name);
    await expect(page.locator("#win")).toBeVisible();
    await expect(page.locator(`.tab[data-mode=${mode}] .tick`)).toBeVisible();
    expect((await stored(page, "stats:" + mode)).won).toBe(1);
  });
}

test("photo: the portrait sharpens with each miss and faces are hidden in suggestions", async ({ page }) => {
  await open(page);
  await page.locator(".tab[data-mode=photo]").click();
  const t = await answer(page, "photo");
  await expect(page.locator(".photo-stage .steps i.on")).toHaveCount(1);
  await page.locator("#guess-input").fill(t.name.slice(0, 3));
  await expect(page.locator("#suggestions li").first()).toBeVisible();
  await expect(page.locator("#suggestions img")).toHaveCount(0);
  const wrong = await wrongPeople(page, 1);
  await guess(page, wrong[0].name);
  await expect(page.locator(".photo-stage .steps i.on")).toHaveCount(2);
  await guess(page, t.name);
  await expect(page.locator("#win")).toBeVisible();
});

test("after a win, the next button goes to the next unsolved puzzle", async ({ page }) => {
  await open(page);
  await page.locator(".tab[data-mode=emoji]").click();
  await guess(page, (await answer(page, "emoji")).name);
  await page.locator("#to-next").click();
  await expect(page.locator(".tab[aria-selected=true]")).toHaveAttribute("data-mode", "classic");
});

test("the same person can't be guessed twice and unknown names are refused", async ({ page }) => {
  await open(page);
  const [p] = await wrongPeople(page, 1);
  await guess(page, p.name);
  await page.locator("#guess-input").fill(p.name);
  await expect(page.locator("#suggestions .s-name", { hasText: p.name })).toHaveCount(0);
  await page.locator("#guess-input").fill("Zzzzzz");
  await page.keyboard.press("Enter");
  await expect(page.locator("#toast")).toHaveText("Tokio asmens sąraše nėra.");
});

test("search ignores diacritics and finds aliases", async ({ page }) => {
  await open(page);
  await page.locator("#guess-input").fill("sarunas marc");
  await expect(page.locator("#suggestions .s-name").first()).toHaveText("Šarūnas Marčiulionis");
  await page.locator("#guess-input").fill("Donatas Montvydas");
  await expect(page.locator("#suggestions .s-name").first()).toHaveText("Donny Montell");
});
