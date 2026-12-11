#!/usr/bin/env node
// Android smoke test: install the debug APK, open the app, drive its WebView over CDP.
// Usage: node scripts/e2e-android.mjs [path/to/app.apk] [--serial emulator-5554]
// Covers: Home, search, Word Counter, back, recents, then the token page (engine, plugin ping, fonts, theme).
// Needs: a running emulator or phone (adb devices), a debug build (WebView debugging is on only in debug).
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright-core";

const PKG = "com.ultimatetoolkit.app";
const PORT = 9333;
const root = fileURLToPath(new URL("..", import.meta.url));
const sdk = process.env.ANDROID_HOME ?? process.env.ANDROID_SDK_ROOT;
const adbPath = sdk ? join(sdk, "platform-tools", process.platform === "win32" ? "adb.exe" : "adb") : "adb";
const args = process.argv.slice(2);
const s = args.indexOf("--serial");
const serial = s >= 0 ? ["-s", args[s + 1]] : [];
const adb = (...a) => execFileSync(adbPath, [...serial, ...a], { encoding: "utf8" }).trim();

const newestApk = () => {
  const dir = join(root, "src-tauri/gen/android/app/build/outputs/apk");
  const walk = (d) =>
    readdirSync(d, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory()
        ? walk(join(d, e.name))
        : e.name.endsWith(".apk") && /debug/.test(e.name)
          ? [join(d, e.name)]
          : [],
    );
  const apks = existsSync(dir) ? walk(dir).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs) : [];
  return apks[0];
};

const fail = (msg) => {
  console.error(`FAIL  ${msg}`);
  process.exit(1);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const apk = args.find((a) => a.endsWith(".apk")) ?? newestApk();
if (!apk) fail("no debug APK. Run: pnpm tauri android build --debug --apk --target x86_64");
console.log(`apk   ${apk}`);
adb("install", "-r", apk);

adb("shell", "am", "force-stop", PKG);
const start = adb("shell", "am", "start", "-W", "-n", `${PKG}/.MainActivity`);
console.log(`start ${start.match(/TotalTime: \d+/)?.[0] ?? start}`);

// The WebView exposes a devtools socket named after its process id.
let socket;
for (let t = 0; t < 40 && !socket; t++) {
  const pid = adb("shell", "pidof", PKG);
  const unix = adb("shell", "cat", "/proc/net/unix");
  socket = unix.match(new RegExp(`@(webview_devtools_remote_${pid})`))?.[1];
  if (!socket) await sleep(250);
}
if (!socket) fail("no webview_devtools_remote socket (is this a debug build?)");
adb("forward", `tcp:${PORT}`, `localabstract:${socket}`);

const browser = await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`);
try {
  const page = browser.contexts()[0]?.pages()[0];
  if (!page) fail("no page in the WebView");

  // Phase 2 shell: Home, search, one light tool, the SQLite-backed recents.
  await page.getByRole("link", { name: /^Search [\d,]+ tools$/ }).waitFor({ timeout: 15000 });
  console.log("ok    home shows the search bar");
  await page.getByRole("link", { name: /^Search/ }).click();
  await page.getByRole("searchbox", { name: "Search tools" }).fill("word count");
  await page
    .getByRole("button", { name: /^Word Counter/ })
    .first()
    .click();
  await page.getByRole("textbox", { name: "Text" }).fill("The quick brown fox jumps over the lazy dog.");
  await page.getByText("Words", { exact: true }).waitFor();
  const words = await page.locator(".stats div").first().locator("b").textContent();
  if (words !== "9") fail(`word counter says ${words} words, expected 9`);
  console.log("ok    word counter counts 9 words");
  await page.goBack();
  await page.goBack();
  await page.getByRole("button", { name: /^Word Counter/ }).waitFor();
  console.log("ok    back returns to Home and Word Counter is in Recent");

  await page.evaluate(() => (location.hash = "#/dev/tokens"));
  const version = page.getByTestId("engine-version");
  await version.filter({ hasText: /^\d+\.\d+\.\d+$/ }).waitFor({ timeout: 15000 });
  console.log(`ok    engine_version = ${await version.textContent()}`);

  const platform = await page.getByTestId("platform").textContent();
  if (!platform?.startsWith("android")) fail(`plugin ping returned "${platform}"`);
  console.log(`ok    plugin ping = ${platform}`);

  await page.getByRole("heading", { name: "Design tokens" }).waitFor();
  const fonts = await page.evaluate(async () => {
    await document.fonts.ready;
    const loaded = (family) =>
      [...document.fonts].some((f) => f.family.replace(/"/g, "") === family && f.status === "loaded");
    return { inter: loaded("Inter"), caveat: loaded("Caveat") };
  });
  if (!fonts.inter || !fonts.caveat) fail(`fonts not loaded: ${JSON.stringify(fonts)}`);
  console.log("ok    Inter and Caveat loaded from the app bundle");

  const theme = await page.evaluate(() => document.documentElement.dataset.theme);
  if (theme !== "light") fail(`default theme is ${theme}, expected light`);
  console.log("ok    light theme by default");
} finally {
  await browser.close().catch(() => {});
  adb("forward", "--remove", `tcp:${PORT}`);
}
console.log("PASS");
