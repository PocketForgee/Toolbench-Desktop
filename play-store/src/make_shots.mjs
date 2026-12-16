// Google Play screenshots from the real Toolbench screens (play-store/raw, taken from the production web build by
// launch-video/tools/shots.mjs). Run from play-store/: node src/make_shots.mjs, then python src/finish.py
// (RGB without alpha, optimised PNG, sizes asserted).
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
const require = createRequire(import.meta.url + "/../../../package.json");
const { chromium } = require("playwright-core");

// stem, screen, title (*one* accent word), subtitle
const SHOTS = [
  ["01-home", "home", "1,001 tools. *One* app.", "Everything runs on this phone. Nothing uploaded."],
  ["02-browse", "browse", "21 groups for *every* job", "Photos, PDF, video, money, study and more"],
  ["03-search", "search", "Find any tool *fast*", "Type what you need, like “compress”"],
  ["04-photos", "image-compressor", "Smaller photos, *same* look", "JPG, PNG or WebP, many at once"],
  ["05-pdf", "merge-pdf", "Every PDF tool you *need*", "Merge, split, compress, sign and convert"],
  ["06-money", "emi", "Loans, *worked* out", "EMI, interest and the full schedule"],
  ["07-student", "attendance", "Classes left to *75%*", "Grades, attendance, citations and science"],
  ["08-dark", "home-dark", "Day *or* night", "A warm dark theme, and no ads or account"],
];

const page = (layout, s) =>
  pathToFileURL(resolve("src/shot.html")).href +
  `?layout=${layout}&img=${encodeURIComponent(s[1])}&t=${encodeURIComponent(s[2])}&s=${encodeURIComponent(s[3])}`;

const OUT = [
  ["phone-screenshots", "phone", 1080, 1920, 1],
  ["tablet-7in", "wide", 1280, 720, 1.5],
  ["tablet-10in", "wide", 1280, 720, 2],
];

const b = await chromium.launch({ channel: "msedge" });
for (const [dir, layout, w, h, dpr] of OUT) {
  mkdirSync(dir, { recursive: true });
  const p = await (await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr })).newPage();
  for (const s of SHOTS) {
    await p.goto(page(layout, s), { waitUntil: "load" });
    await p.evaluate(() => document.fonts.ready);
    await p.waitForTimeout(200);
    await p.screenshot({ path: `${dir}/${s[0]}.png` });
  }
  console.log(dir, "done");
}
const p = await (await b.newContext({ viewport: { width: 1024, height: 500 }, deviceScaleFactor: 1 })).newPage();
await p.goto(pathToFileURL(resolve("src/feature.html")).href, { waitUntil: "load" });
await p.evaluate(() => document.fonts.ready);
await p.screenshot({ path: "feature-graphic-1024x500.png" });
await b.close();
