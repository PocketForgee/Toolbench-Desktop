// Drives the primary flow in a prototype and screenshots every state.
// Usage: node tools/flow-test.mjs <prototype-folder> [desktop|phone|both]
// Every prototype uses the same control names, so one script tests all five.
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { extname, join, resolve } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.APPDATA + "/npm/node_modules/@playwright/cli/node_modules/playwright-core");

const proto = process.argv[2];
const which = process.argv[3] ?? "both";
const ROOT = resolve("prototypes");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".jpg": "image/jpeg", ".png": "image/png", ".txt": "text/plain", ".svg": "image/svg+xml", ".css": "text/css" };
const server = createServer(async (req, res) => {
  try {
    let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (p.endsWith("/")) p += "index.html";
    const body = await readFile(join(ROOT, p));
    res.writeHead(200, { "content-type": TYPES[extname(p)] ?? "application/octet-stream" }); res.end(body);
  } catch { res.writeHead(404); res.end("not found"); }
}).listen(0);
const port = server.address().port;

const VIEWPORTS = { desktop: { width: 1440, height: 900 }, phone: { width: 412, height: 915, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } };
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? "msedge" });
const problems = [];

for (const [vpName, vp] of Object.entries(VIEWPORTS)) {
  if (which !== "both" && which !== vpName) continue;
  const out = `.shots/${proto}/${vpName}`; await mkdir(out, { recursive: true });
  const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: vp.isMobile, hasTouch: vp.hasTouch, deviceScaleFactor: vp.deviceScaleFactor ?? 1, acceptDownloads: true });
  const page = await ctx.newPage();
  page.on("console", (m) => { if (m.type() === "error" || m.type() === "assert") problems.push(`[${vpName}] console ${m.type()}: ${m.text()}`); });
  page.on("pageerror", (e) => problems.push(`[${vpName}] page error: ${e.message}`));
  let n = 0;
  const shot = async (name) => { await page.waitForTimeout(250); await page.screenshot({ path: `${out}/${String(++n).padStart(2, "0")}-${name}.png` }); };
  const step = async (name, fn) => { try { await fn(); } catch (e) { problems.push(`[${vpName}] step "${name}" failed: ${e.message.split("\n")[0]}`); } };
  const click = (re) => page.getByRole("button", { name: re }).first().click({ timeout: 8000 });

  await page.goto(`http://localhost:${port}/${proto}/`);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForTimeout(600);
  await shot("home");

  await step("palette", async () => {
    if (vpName === "phone") await page.getByRole("button", { name: /search|find a tool/i }).first().click();
    else await page.keyboard.press("Control+k");
    await page.waitForTimeout(150);
    await page.keyboard.type("compress image", { delay: 25 });
    await shot("palette");
    await page.keyboard.press("Enter");
  });
  await page.waitForTimeout(300);
  await shot("tool-empty");

  await step("samples", () => click(/use sample files/i));
  await page.waitForTimeout(60);
  await shot("files-loading");
  await page.waitForFunction(() => !document.body.innerText.includes("Reading…"), null, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(900);
  await shot("files-ready-error");

  await step("disabled-export", async () => {
    const save = page.getByRole("button", { name: /save as zip/i }).first();
    if (await save.count() && await save.isVisible() && !(await save.isDisabled())) problems.push(`[${vpName}] Save as ZIP is enabled before compressing`);
  });
  await step("open-options-if-sheet", async () => { const b = page.getByRole("button", { name: /^options$/i }).first(); if (await b.count() && await b.isVisible()) { await b.click(); await shot("options-sheet"); } });
  await step("run", () => click(/^compress \d+ image/i));
  await page.waitForTimeout(120);
  await shot("working");
  await page.waitForFunction(() => /all compressed|compressed/i.test(document.body.innerText) && !/compressing \d+ of/i.test(document.body.innerText), null, { timeout: 60000 }).catch(() => problems.push(`[${vpName}] compression did not finish`));
  await page.waitForTimeout(500);
  await shot("done");

  await step("confirm-clear", async () => {
    await click(/^clear$/i);
    await page.waitForTimeout(200);
    await shot("confirm");
    await click(/keep them/i);
  });

  await step("zip", async () => {
    const dl = page.waitForEvent("download", { timeout: 10000 }); dl.catch(() => {});
    const sheet = page.getByRole("button", { name: /^options$/i }).first(); if (await sheet.count() && await sheet.isVisible()) await sheet.click();
    await click(/save as zip/i);
    const d = await dl; const p = `${out}/out.zip`; await d.saveAs(p);
    const b = await readFile(p); if (b.readUInt32LE(0) !== 0x04034b50) problems.push(`[${vpName}] ZIP has a bad header`);
  });

  await step("send-to-pdf", async () => {
    const sheet = page.getByRole("button", { name: /^options$/i }).first(); if (await sheet.count() && await sheet.isVisible()) await sheet.click();
    await click(/send to images to pdf/i);
  });
  await page.waitForTimeout(500);
  await shot("pdf-chain");
  await step("make-pdf", async () => {
    const sheet = page.getByRole("button", { name: /^options$/i }).first(); if (await sheet.count() && await sheet.isVisible()) await sheet.click();
    await click(/^make pdf$/i);
    await page.waitForFunction(() => /pdf ready|save pdf/i.test(document.body.innerText) && !/adding page/i.test(document.body.innerText), null, { timeout: 30000 });
    await page.waitForTimeout(300);
    await shot("pdf-done");
    const dl = page.waitForEvent("download", { timeout: 10000 }); dl.catch(() => {});
    await click(/^save pdf$/i);
    const d = await dl; const p = `${out}/out.pdf`; await d.saveAs(p);
    const b = await readFile(p); if (b.toString("latin1", 0, 5) !== "%PDF-") problems.push(`[${vpName}] PDF has a bad header`);
  });
  const sw = await page.evaluate(() => document.documentElement.scrollWidth); if (sw > vp.width + 1) { const who = await page.evaluate((w) => [...document.querySelectorAll("body *")].filter((e) => e.getBoundingClientRect().right > w + 1 && getComputedStyle(e).position !== "fixed").slice(-3).map((e) => e.tagName + "." + e.className + " " + Math.round(e.getBoundingClientRect().right)).join(" | "), vp.width); problems.push(`[${vpName}] page scrolls sideways: ${sw}px wide: ${who}`); }
  await ctx.close();
}
await browser.close(); server.close();
console.log(problems.length ? problems.join("\n") : "flow OK: no problems");
