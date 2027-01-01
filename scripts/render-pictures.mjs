// Draws the home screen icons and the picture that social media shows for a link.
// Needs the built site: npm run build, node scripts/serve.mjs, then node scripts/render-pictures.mjs
import { readFileSync } from "node:fs";
import { chromium } from "@playwright/test";

const browser = await chromium.launch({ channel: "chrome" });
const svg = readFileSync("src/app/icon.svg", "utf8");
const icon = await browser.newPage();
for (const [name, size, edge] of [["icon-192", 192, 0], ["icon-512", 512, 0], ["icon-maskable", 512, 0.12], ["apple-icon", 180, 0.06]]) {
  const solid = edge > 0 ? svg.replace('rx="7" ', "") : svg;
  await icon.setViewportSize({ width: size, height: size });
  await icon.setContent(`<body style="margin:0;background:${edge > 0 ? "#fbfcfe" : "transparent"}"><div style="width:${size * (1 - 2 * edge)}px;margin:${size * edge}px">${solid}</div>`);
  await icon.screenshot({ path: name === "apple-icon" ? "src/app/apple-icon.png" : `public/${name}.png`, omitBackground: true });
}

const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, reducedMotion: "reduce" });
await page.goto("http://127.0.0.1:4173/", { waitUntil: "networkidle" }); // after that, the page does not redraw itself
await page.evaluate(() => {
  const heading = document.querySelector(".intro h1").outerHTML;
  const brand = document.querySelector(".brand").outerHTML;
  document.body.innerHTML = `<div class="sheet" style="margin:56px 70px 0;height:640px;padding:64px 76px;display:grid;align-content:start;gap:38px">
    <div style="font-size:30px">${brand}</div><div class="intro" style="--text-display:92px">${heading}</div>
    <p class="lead" style="font-size:31px">Last Look finds the small mistakes in your research paper.<br>Free, and your paper never leaves your device.</p></div>`;
});
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: "public/share.png" });
await browser.close();
