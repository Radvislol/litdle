// Endless mode: every puzzle type, its deck, filters and saved state.
import { test, expect, open, answer, guess, stored, go, endlessOptions } from "./helpers.mjs";

const fits = {
  classic: () => true,
  emoji: p => p.emoji?.length === 4,
  works: p => p.works?.length > 0,
  photo: p => !!p.img,
  quote: p => p.quotes?.length >= 3,
};

for (const kind of Object.keys(fits)) {
  test(`endless ${kind}: deals a fitting person who isn't today's answer, and moves on after a win`, async ({ page }) => {
    await open(page);
    await go(page, "endless");
    await endlessOptions(page);
    await page.locator(`.kind[data-kind=${kind}]`).click();
    await page.locator("#dlg-endless .btn.wide").click();
    const st = await stored(page, "endless");
    expect(st.kind).toBe(kind);
    const t = await page.evaluate(id => PEOPLE.find(p => p.id === id), st.target);
    expect(fits[kind](t)).toBeTruthy();
    expect(t.id).not.toBe((await answer(page, kind)).id);
    await expect(page.locator("#stage")).toBeVisible({ visible: kind !== "classic" });

    await guess(page, t.name);
    await expect(page.locator("#next")).toBeVisible();
    await page.locator("#next").click();
    const next = await stored(page, "endless");
    expect(next.kind).toBe(kind);
    expect(next.target).not.toBe(st.target);
    expect((await stored(page, kind === "classic" ? "statsEndless" : "statsEndless:" + kind)).won).toBe(1);
  });
}

test("endless keeps the person and puzzle type across a reload", async ({ page }) => {
  await open(page);
  await go(page, "endless");
  await endlessOptions(page);
  await page.locator(".kind[data-kind=works]").click();
  await page.keyboard.press("Escape");
  const before = await stored(page, "endless");
  await page.reload();
  await go(page, "endless");
  await expect(page.locator("#status-meta")).toContainText("Begalinis: Kūriniai");
  await endlessOptions(page);
  await expect(page.locator(".kind[data-kind=works]")).toHaveClass(/\bon\b/);
  expect((await stored(page, "endless")).target).toBe(before.target);
});

test("a field filter only deals people from that field, and the deck doesn't repeat", async ({ page }) => {
  await open(page);
  await go(page, "endless");
  await endlessOptions(page);
  await page.locator(".chip[data-f=Muzika]").click();
  await page.locator(".seg-btn[data-level=all]").click();
  await page.locator("#dlg-endless .btn.wide").click();
  await expect(page.locator("#status-meta")).toContainText("Klasika · visi · Muzika");
  const seen = new Set();
  for (let i = 0; i < 12; i++) {
    const st = await stored(page, "endless");
    const p = await page.evaluate(id => PEOPLE.find(x => x.id === id), st.target);
    expect(p.field).toBe("Muzika");
    expect(seen.has(p.id)).toBe(false);
    seen.add(p.id);
    await page.locator("#skip").click();
  }
});

test("giving up shows the answer and counts as played", async ({ page }) => {
  await open(page);
  await go(page, "endless");
  const st = await stored(page, "endless");
  const other = await page.evaluate(id => PEOPLE.find(p => p.id !== id).name, st.target);
  await guess(page, other);
  await page.locator("#give-up").click();
  await expect(page.locator("#status-title")).toHaveText("Kitą kartą pavyks");
  await expect(page.locator("#win h2")).toHaveText("Teisingas atsakymas");
  const s = await stored(page, "statsEndless");
  expect([s.played, s.won]).toEqual([1, 0]);
});
