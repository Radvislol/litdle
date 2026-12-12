// Checks the generated data (js/data.js, js/schedule.js) and the files the site needs.
// Run with `npm run test:data`; the weekly rebuild runs it before committing new data.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PEOPLE, SCHEDULE, ROLES, EPOCH, BUILDER_EPOCH, QUOTES_SHOWN, read, exists, dayIndex } from "./site.mjs";

const FIELDS = ["Politika", "Muzika", "Sportas", "Kinas ir teatras", "TV ir humoras", "Literatūra", "Istorija", "Mokslas", "Menas", "Verslas"];
const BY_ID = Object.fromEntries(PEOPLE.map(p => [p.id, p]));
const MODES = ["emoji", "works", "photo", "quote"];
const POOL = {
  emoji: p => p.emoji?.length === 4,
  works: p => p.works?.length >= 1,
  photo: p => !!p.img,
  quote: p => p.quotes?.length >= QUOTES_SHOWN,
};
const problems = (list, check) => list.flatMap(p => { const why = check(p); return why ? [`${p.name}: ${why}`] : []; });

test("every person has the fields the game reads, in the right shape", () => {
  assert.ok(PEOPLE.length >= 300, `only ${PEOPLE.length} people`);
  assert.deepEqual(problems(PEOPLE, p =>
    !/^Q\d+$/.test(p.id) ? "id" :
    !p.name?.trim() ? "name" :
    !["m", "f"].includes(p.gender) ? "gender" :
    !FIELDS.includes(p.field) ? `field ${p.field}` :
    !Array.isArray(p.roles) || !p.roles.length ? "no roles" :
    !Number.isInteger(p.born) ? "birth year" :
    p.died != null && !(Number.isInteger(p.died) && p.died >= p.born) ? "death year" :
    !p.place ? "birthplace" :
    !p.clue?.trim() ? "clue" :
    !(p.fame >= 0 && p.fame <= 100) ? `fame ${p.fame}` : null), []);
});

test("ids and names are unique", () => {
  const dup = xs => xs.filter((x, i) => xs.indexOf(x) !== i);
  assert.deepEqual(dup(PEOPLE.map(p => p.id)), []);
  assert.deepEqual(dup(PEOPLE.map(p => p.name)), []);
});

test("every role has a label in js/game.js", () => {
  const unknown = [...new Set(PEOPLE.flatMap(p => p.roles))].filter(r => !ROLES[r]);
  assert.deepEqual(unknown, []);
  for (const [k, v] of Object.entries(ROLES)) assert.ok(Array.isArray(v) && v.length === 2 && v.every(Boolean), `role ${k}`);
});

test("clues don't give the surname away", () => {
  // the surname without its ending (Sabon-, Grybauskait-), at the start of any word of the clue
  assert.deepEqual(problems(PEOPLE, p => {
    const surname = p.name.split(/\s+/).pop().split("-")[0], stem = surname.slice(0, -2).toLowerCase();
    if (stem.length < 4) return null;
    return p.clue.toLowerCase().split(/[^\p{L}]+/u).some(w => w.startsWith(stem)) ? `clue names ${surname}` : null;
  }), []);
});

test("portraits exist and have a credit", () => {
  assert.deepEqual(problems(PEOPLE.filter(p => p.img), p =>
    !/^img\/Q\d+\.jpg$/.test(p.img) ? `path ${p.img}` : !exists(p.img) ? "file missing" :
    !(p.credit?.page && p.credit?.license) ? "no credit" :
    /^(.{4,}?)\s*\1$/.test(p.credit.author) ? `doubled author "${p.credit.author}"` : null), []);
});

test("emoji, works and quotes are well formed", () => {
  assert.deepEqual(problems(PEOPLE, p =>
    p.emoji && !(p.emoji.length === 4 && p.emoji.every(e => typeof e === "string" && e.trim())) ? "emoji" :
    p.emoji && new Set(p.emoji).size !== 4 ? "repeated emoji" :
    p.works && !(p.works.length <= 4 && p.works.every(w => w.length === 2 && w[0]?.trim() && w[1]?.trim())) ? "works" :
    p.quotes && !(p.quotes.length >= QUOTES_SHOWN && p.quotes.length <= 12 && p.quotePage &&
      p.quotes.every(([q, src]) => q.length >= 30 && q.length <= 220 && (src === null || typeof src === "string"))) ? "quotes" : null), []);
});

test("the epoch matches in js/game.js, scripts/build_data.py and js/schedule.js", () => {
  assert.equal(SCHEDULE.epoch, EPOCH);
  assert.equal(BUILDER_EPOCH, EPOCH);
});

test("the schedule reaches at least a year ahead for every mode", () => {
  const need = dayIndex() + 365;
  assert.ok(SCHEDULE.ids.length > need, `classic ends at day ${SCHEDULE.ids.length}`);
  for (const m of MODES) assert.ok(SCHEDULE.modes[m]?.length > need, `${m} ends at day ${SCHEDULE.modes[m]?.length}`);
});

test("scheduled answers exist and belong to their puzzle's pool", () => {
  assert.deepEqual(SCHEDULE.ids.filter(id => !BY_ID[id]), [], "classic");
  for (const m of MODES) {
    const bad = SCHEDULE.modes[m].filter(id => !BY_ID[id] || !POOL[m](BY_ID[id]));
    assert.deepEqual([...new Set(bad)], [], m);
  }
});

test("no two puzzles share a person on the same day, and nobody comes back the next day", () => {
  const clashes = [], repeats = [];
  SCHEDULE.ids.forEach((id, d) => {
    const day = [id, ...MODES.map(m => SCHEDULE.modes[m][d])];
    if (new Set(day).size < day.length) clashes.push(d);
  });
  for (const [m, list] of [["classic", SCHEDULE.ids], ...MODES.map(m => [m, SCHEDULE.modes[m]])])
    list.forEach((id, d) => { if (d && list[d - 1] === id) repeats.push(`${m} day ${d}`); });
  assert.deepEqual(clashes, []);
  assert.deepEqual(repeats, []);
});

test("the files the page, the manifest and the offline copy refer to exist", () => {
  const html = read("index.html");
  const local = [...html.matchAll(/(?:src|href)="([^"#:]+)"/g)].map(m => m[1]).filter(f => !f.startsWith("data:"));
  const manifest = JSON.parse(read("manifest.webmanifest"));
  const shell = JSON.parse(read("sw.js").match(/const SHELL = (\[[\s\S]*?\]);/)[1].replace(/'/g, '"'));
  const files = [...local, ...manifest.icons.map(i => i.src), ...shell.filter(f => f !== "./")];
  assert.deepEqual(files.filter(f => !exists(f)), []);
});

test("the link preview points at this site and at a 1200×630 picture that exists", () => {
  const html = read("index.html");
  const tag = name => html.match(new RegExp(`<meta property="${name}" content="([^"]+)">`))?.[1];
  const site = html.match(/<link rel="canonical" href="([^"]+)">/)[1];
  assert.equal(tag("og:url"), site);
  assert.ok(tag("og:image").startsWith(site), "og:image is on the same site");
  const file = tag("og:image").slice(site.length);
  assert.ok(exists(file), `${file} exists`);
  const png = readFileSync(new URL("../" + file, import.meta.url));
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630]);
  assert.deepEqual([tag("og:image:width"), tag("og:image:height")], ["1200", "630"]);
});
