// Renders src/thumbnail.html at 1280x720, DPR 2, with Edge through playwright-core. Then run make_thumb.py.
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
const require = createRequire(import.meta.url + "/../../../package.json");
const { chromium } = require("playwright-core");
const b = await chromium.launch({ channel: "msedge" });
const p = await (await b.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 })).newPage();
await p.goto(pathToFileURL(resolve("src/thumbnail.html")).href, { waitUntil: "load" });
await p.evaluate(() => document.fonts.ready);
await p.screenshot({ path: "src/thumbnail-2x.png" });
await b.close();
