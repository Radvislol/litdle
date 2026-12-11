// Link previews, the mistake report link and (optional) visitor counts.
import { test, expect, open, answer, wrongPeople, guess } from "./helpers.mjs";

test("the page has a link preview whose picture is served", async ({ page, request }) => {
  await open(page);
  const meta = prop => page.locator(`meta[property="${prop}"]`).getAttribute("content");
  expect(await meta("og:title")).toBe("Litdle – atspėk dienos lietuvį");
  const img = new URL(await meta("og:image"));
  expect(img.pathname).toMatch(/\/img\/preview\.png$/);
  const res = await request.get(img.pathname.replace(/^\/[^/]+/, "")); // the same file on the local copy
  expect(res.ok()).toBe(true);
  expect(res.headers()["content-type"]).toBe("image/png");
  expect(await page.locator('meta[name="twitter:card"]').getAttribute("content")).toBe("summary_large_image");
});

test("the answer card links to a mistake report about that person and puzzle", async ({ page }) => {
  await open(page);
  const t = await answer(page, "classic");
  await guess(page, t.name);
  const href = await page.locator("#win .report a").getAttribute("href");
  const url = new URL(href);
  expect(url.origin + url.pathname).toBe("https://github.com/radvislol/litdle/issues/new");
  expect(url.searchParams.get("template")).toBe("klaida.yml");
  expect(url.searchParams.get("person")).toBe(`${t.name} (${t.id})`);
  expect(url.searchParams.get("puzzle")).toMatch(/^Klasika Nr\. \d+$/);
});

test("with no GoatCounter code nothing is loaded or counted", async ({ page }) => {
  const outside = [];
  page.on("request", r => { if (/goatcounter|zgo\.at/.test(r.url())) outside.push(r.url()); });
  await open(page);
  await guess(page, (await answer(page, "classic")).name);
  await expect(page.locator("#privacy")).toBeHidden();
  expect(outside).toEqual([]);
});

test("with a GoatCounter code, starting and solving today's puzzles is counted, archive replays aren't", async ({ page }) => {
  // the page with a code filled in, and a stand-in for GoatCounter's script that records what it's given
  await page.route(u => u.pathname === "/", async route => {
    const res = await route.fetch();
    await route.fulfill({ response: res, body: (await res.text()).replace('<meta name="goatcounter" content="">', '<meta name="goatcounter" content="litdle-test">') });
  });
  let src;
  await page.route("https://gc.zgo.at/count.js", route => {
    src = route.request().url();
    route.fulfill({ contentType: "text/javascript", body: "window.goatcounter = { count: o => (window.counted ||= []).push(o.path) };" });
  });
  await open(page);
  expect(await page.locator("script[data-goatcounter]").getAttribute("data-goatcounter")).toBe("https://litdle-test.goatcounter.com/count");
  await expect(page.locator("#privacy")).toBeVisible();
  const n = await page.evaluate(() => Math.round((Date.parse(new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Vilnius" }).format(new Date())) - Date.parse(SCHEDULE.epoch)) / 864e5) + 1);

  for (const p of await wrongPeople(page, 3)) await guess(page, p.name);
  await guess(page, (await answer(page, "classic")).name);
  await page.locator(".tab[data-mode=emoji]").click();
  await guess(page, (await answer(page, "emoji")).name);
  await page.locator(".tab[data-mode=endless]").click();
  await guess(page, await page.evaluate(() => PEOPLE.find(p => p.id === JSON.parse(localStorage.getItem("litdle:endless")).target).name));
  if (n > 1) {
    await page.locator(".tab[data-mode=classic]").click();
    await page.locator("#open-archive").click();
    await page.locator('#archive button[data-n="0"]').click();
    await guess(page, await page.evaluate(() => PEOPLE.find(p => p.id === SCHEDULE.ids[0]).name));
  }
  expect(src).toBe("https://gc.zgo.at/count.js");
  expect(await page.evaluate(() => window.counted)).toEqual([
    `classic/${n}/pradeta`, `classic/${n}/atspeta/4-6`,
    `emoji/${n}/pradeta`, `emoji/${n}/atspeta/1`,
    "begalinis/classic/atspeta",
  ]);
});
