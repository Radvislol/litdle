// Loads the site's generated data the way the browser does, for the Node tests.
import { readFileSync, existsSync } from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const read = f => readFileSync(path.join(ROOT, f), "utf8");
export const exists = f => existsSync(path.join(ROOT, f));

// Copied out through JSON so the arrays and objects belong to this context (deepEqual checks that).
function run(file) {
  const window = {};
  vm.runInNewContext(read(file), { window });
  return JSON.parse(JSON.stringify(window));
}
export const PEOPLE = run("js/data.js").PEOPLE;
export const SCHEDULE = run("js/schedule.js").SCHEDULE;

const game = read("js/game.js");
// the role table and constants at the top of js/game.js
export const ROLES = JSON.parse(JSON.stringify(vm.runInNewContext("(" + game.match(/const ROLES = (\{[\s\S]*?\n  \});/)[1] + ")")));
export const EPOCH = game.match(/const EPOCH = "([\d-]+)"/)[1];
export const QUOTES_SHOWN = +game.match(/const QUOTES_SHOWN = (\d+)/)[1];
export const BUILDER_EPOCH = read("scripts/build_data.py").match(/^EPOCH = "([\d-]+)"/m)[1];

// Day number of a date in Vilnius, counted from the epoch (day 0 = puzzle #1).
export function dayIndex(date = new Date()) {
  const d = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Vilnius" }).format(date);
  return Math.round((Date.parse(d) - Date.parse(EPOCH)) / 864e5);
}
