// Renders scripts/preview.html to img/preview.png, the picture shown when a link to the game is shared.
// Needs the dev dependencies (npm install) and a Chromium for Playwright.
import { chromium } from "@playwright/test";
import { fileURLToPath } from "node:url";

const root = new URL("..", import.meta.url);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.goto(new URL("scripts/preview.html", root).href);
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: fileURLToPath(new URL("img/preview.png", root)) });
await browser.close();
console.log("wrote img/preview.png");
