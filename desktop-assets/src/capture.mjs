// Takes raw/*.png from the running Windows app. Run from desktop-assets/:
//   node src/capture.mjs <toolkit.exe> <folder with the sample files> [shot ...]
// The program must be a build with its own identifier (README.md), so the user's Toolbench data stays out of it.
import { createRequire } from "node:module";
import { Buffer } from "node:buffer";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import process from "node:process";
const { chromium } = createRequire(import.meta.url)("../../node_modules/playwright-core");

const [exe, samples, ...only] = process.argv.slice(2);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const data = (id) => join(process.env.APPDATA, id);
const stamp = () =>
  ["toolkit.sqlite", "toolkit.sqlite-wal"]
    .map((f) => {
      const p = join(data("com.ultimatetoolkit.app"), f);
      return existsSync(p) ? `${statSync(p).size} ${statSync(p).mtimeMs}` : "";
    })
    .join();
const untouched = stamp();

const env = {
  ...process.env,
  WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS:
    "--remote-debugging-port=9333 --disable-renderer-backgrounding --disable-backgrounding-occluded-windows",
};
const run = (args = []) => spawn(exe, args, { env, cwd: samples, stdio: "ignore" });
const app = run();
const stop = (why) => {
  app.kill();
  if (why) {
    console.error(why);
    process.exit(1);
  }
  process.exit(0);
};

let b;
for (let i = 0; !b; i++)
  b = await chromium.connectOverCDP("http://127.0.0.1:9333").catch((e) => (i > 40 ? stop(e.message) : wait(300)));
const pages = () => b.contexts().flatMap((c) => c.pages());
while (!pages().length) await wait(200);
const p = pages()[0];
p.setDefaultTimeout(8000);
await p.getByText("Drop any file").first().waitFor();
if (!existsSync(data("com.ultimatetoolkit.shots")) || stamp() !== untouched)
  stop("This build uses the real app's data. Stopped.");

const cdp = async (page, w, h, dpr) => {
  const c = await page.context().newCDPSession(page);
  await c.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: dpr, mobile: false });
  // The real pointer may rest on the window; a highlighted row would show in the picture.
  if (page === p && !(await p.locator("dialog[open]").count())) await p.mouse.move(2, h - 4);
  await wait(350);
  const { data } = await c.send("Page.captureScreenshot", { format: "png" });
  return Buffer.from(data, "base64");
};
mkdirSync("raw", { recursive: true });
mkdirSync("screenshots-plain", { recursive: true });
/** One state, twice: wide for the captioned image, 16:9 at 4K for the plain one. */
async function snap(name, plain) {
  await p.mouse.move(2, 690);
  await p.evaluate(() => {
    if (!document.querySelector("dialog[open]")) document.activeElement?.blur?.();
    document.querySelectorAll(".dk-page, .side, .side *").forEach((e) => e.scrollTop && (e.scrollTop = 0));
  });
  await wait(400);
  writeFileSync(`raw/${name}.png`, await cdp(p, 1456, 700, 2.5));
  writeFileSync(`screenshots-plain/${plain}.png`, await cdp(p, 1536, 864, 2.5));
  await cdp(p, 1456, 700, 1);
  console.log(name);
}
const go = async (r) => {
  await p.evaluate((r) => (location.hash = r), r);
  await wait(400);
};
/** Names beside the sidebar's icons on the pages about the whole app, icons only beside a tool. */
async function names(on) {
  const button = p.getByRole("button", { name: on ? "Show the sidebar's names" : "Hide the sidebar's names" });
  if (await button.count()) await button.click();
  await wait(300);
}
/** Files handed over as Explorer does, then the tool picked in "Open with". */
async function openWith(files, tool) {
  await names(false);
  await go("/");
  run(files);
  const d = p.getByRole("dialog");
  await d.waitFor();
  await wait(300);
  await d
    .getByText(new RegExp(`^${tool}(…|\\.\\.\\.)?$`))
    .first()
    .click();
  await d.waitFor({ state: "detached" }).catch(() => {});
  await wait(900);
}
const PHOTOS = [
  "Fjord lookout.jpg",
  "Forest waterfall.jpg",
  "Valley morning.jpg",
  "Snow peaks.jpg",
  "Canal houses.jpg",
  "Coast cliffs.jpg",
];
const ORDER = JSON.stringify({
  order: 1042,
  customer: { name: "Harbour Cabins", city: "Oslo" },
  items: [
    { sku: "LAMP-02", name: "Desk lamp", quantity: 2, price: 34 },
    { sku: "MUG-11", name: "Travel mug", quantity: 4, price: 18 },
  ],
  total: 140,
  paid: true,
  notes: null,
  tags: ["gift", "express"],
});
const after = () => p.getByText("After", { exact: true }).first().waitFor({ timeout: 90000 });

const SHOTS = {
  async photos() {
    await openWith(PHOTOS, "Image Compressor");
    await p.getByRole("button", { name: /^Compress \(/ }).click();
    await after();
    await wait(1200);
    await snap("photos", "02-photos");
  },
  async pdf() {
    await openWith(["Coast trip plan.pdf"], "PDF Studio");
    await wait(1500);
    for (const n of [3, 4])
      await p
        .locator(".dk-page img, .dk-page canvas")
        .nth(n - 1)
        .click();
    await wait(500);
    await snap("pdf", "03-pdf");
  },
  async video() {
    await openWith(["Coast trip.mp4"], "Compress Video");
    await wait(2500);
    await p.getByRole("button", { name: /^Compress \(/ }).click();
    await after();
    await wait(1200);
    await snap("video", "04-video");
  },
  async search() {
    await go("/");
    await p.keyboard.press("Control+k");
    await p.keyboard.type("compress");
    await wait(700);
    await snap("search", "05-search");
    await p.keyboard.press("Escape");
    await wait(300);
  },
  async json() {
    await names(false);
    await go("/tool/json-formatter");
    await p.locator("textarea").first().fill(ORDER);
    await wait(1200);
    await snap("json", "06-json");
  },
  async money() {
    await names(false);
    await go("/tool/emi-calculator");
    await wait(900);
    await snap("money", "07-money");
  },
  async groups() {
    await names(true);
    await go("/browse");
    await wait(900);
    await snap("groups", "08-groups");
  },
  // Last, so Home shows the tools used above.
  async home() {
    await names(true);
    await go("/");
    await wait(2500);
    await snap("home", "01-home");
  },
  async dark() {
    await names(true);
    await go("/");
    await p.getByRole("button", { name: "Switch to dark theme" }).click();
    await wait(2500);
    await snap("dark", "09-dark");
    await p.getByRole("button", { name: "Switch to light theme" }).click();
  },
  /** The small window behind the right-click menu, started the way the menu starts it (src-tauri/src/quick.rs). */
  async quick() {
    const open = async (tool, files) => {
      const f = join(tmpdir(), `toolbench-menu-${Date.now()}.txt`);
      writeFileSync(f, [`here\t${tool}`, ...files.map((x) => resolve(samples, x))].join("\n"));
      const before = pages();
      run(["--menu", f]);
      let q;
      for (let i = 0; !(q = pages().find((x) => !before.includes(x))) && i < 40; i++) await wait(200);
      await wait(2200);
      return q;
    };
    const shot = async (q, n) => writeFileSync(`raw/quick-${n}.png`, await cdp(q, 500, 620, 3));
    const list = await open("-", ["Snow peaks.jpg"]);
    await list.getByText("Image Compressor").first().hover();
    await shot(list, 1);
    await list.close();
    const q = await open("image-compressor", ["Snow peaks.jpg"]);
    await q.getByText("After", { exact: true }).waitFor({ timeout: 40000 });
    await wait(1200);
    await shot(q, 2);
    console.log("quick", (await q.evaluate(() => document.body.innerText)).replace(/\n+/g, " | "));
    await q.close();
  },
};
for (const [name, f] of Object.entries(SHOTS)) {
  if (only.length && !only.includes(name)) continue;
  try {
    await f();
  } catch (e) {
    console.log("FAILED", name, e.message.split("\n")[0]);
    await p.keyboard.press("Escape");
  }
}
if (stamp() !== untouched) console.error("WARNING: the real app's data changed while this ran.");
stop();
