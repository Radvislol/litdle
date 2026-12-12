// Shared steps for the browser tests.
import { test as base, expect } from "@playwright/test";

// Every test fails if the page logs an error or throws.
export const test = base.extend({
  page: async ({ page }, use) => {
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
    await use(page);
    expect(errors, "errors in the page").toEqual([]);
  },
});
export { expect };

// Midday in Vilnius on the given day (default: today), so a test never runs across midnight.
export function noonInVilnius(isoDate) {
  const d = isoDate || new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Vilnius" }).format(new Date());
  return new Date(`${d}T12:00:00+02:00`);
}

// Opens the site on a fixed day and closes the rules shown on a first visit.
export async function open(page, { day, path = "/" } = {}) {
  await page.clock.setFixedTime(noonInVilnius(day));
  await page.goto(path);
  const help = page.locator("#dlg-help");
  await expect(help).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(help).toBeHidden();
}

// The answer of a daily puzzle on the page's current day.
export function answer(page, mode) {
  return page.evaluate(mode => {
    const d = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Vilnius" }).format(new Date());
    const n = Math.round((Date.parse(d) - Date.parse(SCHEDULE.epoch)) / 864e5);
    const id = mode === "classic" ? SCHEDULE.ids[n] : SCHEDULE.modes[mode][n];
    return PEOPLE.find(p => p.id === id);
  }, mode);
}

// People to guess wrong: not any of today's answers.
export function wrongPeople(page, count, filter = "") {
  return page.evaluate(([count, filter]) => {
    const d = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Vilnius" }).format(new Date());
    const n = Math.round((Date.parse(d) - Date.parse(SCHEDULE.epoch)) / 864e5);
    const today = new Set([SCHEDULE.ids[n], ...Object.values(SCHEDULE.modes).map(l => l[n])]);
    const keep = filter ? new Function("p", `return ${filter}`) : () => true;
    return PEOPLE.filter(p => !today.has(p.id) && keep(p)).slice(0, count);
  }, [count, filter]);
}

// Types a name and picks exactly that person from the suggestions.
export async function guess(page, name) {
  await page.locator("#guess-input").fill(name);
  await page.locator("#suggestions li", { has: page.locator(".s-name", { hasText: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`) }) })
    .first().dispatchEvent("mousedown");
}

export const stored = (page, key) => page.evaluate(k => JSON.parse(localStorage.getItem("litdle:" + k)), key);

// Switches to a daily puzzle by its step, or to endless mode through the menu.
export async function go(page, mode) {
  if (mode === "endless") return menu(page, "#open-endless");
  await page.locator(`.tab[data-mode=${mode}]`).click();
}

// Opens the menu and picks an entry (e.g. "#open-archive", "#btn-stats"); without one, leaves the menu open.
export async function menu(page, entry) {
  await page.locator("#btn-menu").click();
  await expect(page.locator("#dlg-menu")).toBeVisible();
  if (entry) await page.locator(entry).click();
}

// Opens endless mode's choices.
export async function endlessOptions(page) {
  await page.locator("#endless-opts").click();
  await expect(page.locator("#dlg-endless")).toBeVisible();
}
