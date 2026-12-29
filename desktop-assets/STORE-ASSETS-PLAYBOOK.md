# Store assets playbook for desktop apps

How the Microsoft Store images for Toolbench were made on 2026-12-24, written so that Claude Code can make the same set for another app. This one file is enough: the scripts and page templates are inside it.

It makes 10 captioned screenshots, the same screens without captions, the Store icon, box art, poster, hero art, a feature graphic, the package icons, and the text for the listing form. It does not make a video.

For an Android app, use `APP-LAUNCH-ASSETS-PLAYBOOK.md` in the Toolbench repo instead. It covers Google Play images, the launch video, YouTube and Instagram.

## For you: how to use this file

1. Copy this file into the root of the other project.
2. Open Claude Code there and paste this, with the blanks filled in. "Unknown" is a fine answer; Claude then reads the code.

```text
Read STORE-ASSETS-PLAYBOOK.md and make the store assets for this app by following it.

- App name:
- One-line promise:
- What it does, and for whom:
- Look: the app's own colours and fonts   (or: the Toolbench sketchbook look)
- Icon file:
- How to start the app:
- Facts I confirm (free? ads? account? works offline?):
- Never mention:
- Screens I want shown (optional):
```

The rest of this file is written for Claude.

---

## 1. The method

1. **Real screens, never mock-ups.** A script starts the real app, opens real sample files in it, runs the real features and captures the window. Every number in a picture is what the app gave.
2. **Pages for the layout.** Each image is a small HTML page with the capture, a caption and the app's colours and fonts. Microsoft Edge renders it to PNG through `playwright-core`.
3. **A finishing script.** Python and Pillow remove the alpha channel, check every size and make the package icons and one contact sheet.
4. **Look, fix, repeat.** Open the images, look at them, correct what is wrong and run only that image again.

No image generator and no paid service is used.

## 2. Skills and tools

Two skills were used. Load both with the Skill tool before designing anything.

| Skill | What it did here |
| --- | --- |
| `frontend-design:frontend-design` | Design rules for the page templates: one bold thing per image, a deliberate type scale, no generic AI look, short captions in plain words |
| `svg-logo-designer` | Rules for using the existing mark at every size and shape. **It did not redesign the logo.** |

On this PC both are installed for the user, so they work in every project. On another PC, `frontend-design` comes from the `claude-plugins-official` marketplace, and `svg-logo-designer` is a folder in `~/.claude/skills/`. If one is missing, say so and go on: the templates below already follow the rules.

| Tool | Used for |
| --- | --- |
| `playwright-core` with the installed Microsoft Edge | Driving the app through its debug port, and turning the pages into PNG |
| Python 3 with Pillow 10.1 or newer | Checking sizes, package icons, contact sheet |
| `ffmpeg` | The sample video (only if the app handles video) |
| Edge with `--headless=new --print-to-pdf` | The sample PDFs, printed from HTML |
| Microsoft Learn pages (links in section 3) | The current Store rules |

## 3. What to make, and the Store's rules

These rules were read on Microsoft Learn on 2026-12-24. Read the pages again before starting, because they change:
[images, MSIX](https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/msix/screenshots-and-images),
[images, MSI/EXE](https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/msi/screenshots-and-images),
[listing text](https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/msix/add-and-edit-store-listing-info),
[package icons](https://learn.microsoft.com/en-us/windows/apps/design/iconography/app-icon-construction).

| Partner Center field | Files | Size | Rule |
| --- | --- | --- | --- |
| Desktop screenshots | `screenshots/*.png` | 3840x2160 | 1 to 10, at least 4 advised, 1366x768 or larger |
| Fallback screenshots | `screenshots-plain/*.png` | 3840x2160 | The same screens with nothing added |
| 1:1 App tile icon | `store-logos/app-tile-icon-300x300.png` | 300x300 | Advised; the Store shows it before the package's icon |
| 1:1 Box art | `store-logos/box-art-*.png` | 1080x1080, 2160x2160 | Required for an EXE or MSI listing |
| 2:3 Poster art | `store-logos/poster-*.png` | 720x1080, 1440x2160 | Name in the top two thirds |
| 16:9 Super hero art | `hero/super-hero-*.png` | 1920x1080, 3840x2160 | **No text and no app screens** |
| None: website, social posts | `hero/feature-graphic-1920x1080.png` | 1920x1080 | Has the name and the promise |
| None: the MSIX `Assets` folder | `package-icons/*.png` | 72 files | Scale and target sizes |

All images: PNG, up to 50 MB, nothing important in the bottom third of the logos and hero art.

Microsoft's guidance says not to add logos or marketing messages to screenshots. The captions here go slightly past that, so keep them factual, keep the logo off the screenshots, and always deliver the plain set too.

## 4. Steps

### Step 1. Learn the app

- Read the README, the design files (colours, fonts, icon), the feature list and any earlier store images. If the project already has store images, match their look.
- Collect facts from the code, not from memory: how many features, what works offline, what needs the internet, ads, accounts. Every caption must be true for the version being published.
- Write down 8 to 10 screens in story order: the main screen with the main promise first, then one feature per image, the dark theme or "everything else" last.

### Step 2. Unpack the kit

Section 5 holds the files. From the project root (Git Bash or PowerShell), this writes them to `store-assets/`. It overwrites files of the same name, so run it once.

```sh
python -c "import re,pathlib as p;t=p.Path('STORE-ASSETS-PLAYBOOK.md').read_text('utf-8');[(q:=p.Path('store-assets',n),q.parent.mkdir(parents=True,exist_ok=True),q.write_text(c,'utf-8'),print(q)) for n,c in re.findall(r'^### File: \x60([^\x60]+)\x60\n+\x60{3}\w*\n(.*?)^\x60{3}$',t,re.S|re.M)]"
cd store-assets
npm install
```

Then add what belongs to this app:

| Put here | What |
| --- | --- |
| `src/app.mjs` | Name, promise, captions, how to start the app |
| `src/theme.css` (the `:root` block) | The app's own colours. The values in the file are Toolbench's sketchbook look. |
| `src/fonts/display.woff2`, `src/fonts/hand.woff2` | The app's font, and a second one for the short note on the feature graphic (it can be the same file). Check that the licences allow it. |
| `src/mark.svg` | The app's icon **without its background square**, with the `viewBox` cropped tightly to the drawing. A PNG works too: change `mark` in `app.mjs`. |
| `src/icons/*.svg` | About 15 to 48 small icons the app already uses for its features. Leave the folder out if there are none; hero and poster then show the mark alone. No icon may contain letters or digits, because the hero art must not carry text. |

### Step 3. Make sample files

- Invent believable content with one theme, such as a trip or a small shop. No real people, companies, addresses or client files.
- Photos: free Unsplash photos through `https://picsum.photos/id/<number>/3600/2400`. Rename them to something a person would use ("Snow peaks.jpg").
- PDFs: write an HTML page and print it with Edge. Video: a slideshow of the photos made with `ffmpeg`. Tables: a CSV made with a small script.
- Keep them outside the repo, in a folder with a tidy name. The name can show up in the app.

### Step 4. Make a build that cannot touch the user's data

**Do this before starting the app for the first time.** The installed app, a normal build, and a copied or patched program all open the user's own data. In the Toolbench run a patched copy did exactly that and added 7 entries to the user's recent items.

- **Tauri:** build with another identifier. It then gets its own data folder.

  ```sh
  echo '{"identifier":"com.example.app.shots"}' > shots.json
  pnpm tauri build --debug --no-bundle --config shots.json
  ```

- **Electron:** start a build with another app name or `userData` path.
- **Web app:** nothing to do. The script opens a fresh Edge profile.
- Put both data folders in `RUN` in `app.mjs`. `capture.mjs` stops when the test folder does not appear or the real one changes. That check runs after the start, so it limits damage but does not replace the separate build.

### Step 5. Capture the screens

- Write one function per screen in `STATES` in `capture.mjs`: go there, open the file, press the button, wait for the result, `snap`.
- Each state is taken twice: 1456x700 at scale 2.5 (fits under a caption) and 1536x864 at scale 2.5 (exactly 3840x2160, the plain image).
- Show results, not empty screens: the compressed file with its new size, the filled chart, the finished table.
- Take the main screen last, so its recent items show the sample work. Take the dark theme after that.

```sh
node src/capture.mjs              # all, or only some: node src/capture.mjs home dark
```

A native app without a web view (WPF, WinUI, Qt, Flutter) has no debug port. Capture its window another way, at 200 % display scale or more, save the pictures as `raw/<name>.png`, and go on from step 6. This path was not used for Toolbench.

### Step 6. Make the images

```sh
node src/make.mjs                 # all, or only some: node src/make.mjs hero 03-
python src/finish.py              # sizes checked, package icons, contact-sheet.png
```

Captions: a title of 2 to 5 words with one accent word between asterisks, and one factual line under it. No "best", "#1", prices or competitor names.

### Step 7. Look at every image

Open `contact-sheet.png`, then each image on its own. Check these:

- Text is sharp, complete and spelled correctly. No caption claims something the screen does not show.
- No personal path, name, e-mail address or real file anywhere, also not in title bars and recent lists.
- No highlighted row or tooltip from a resting mouse pointer. No half-loaded thumbnails or spinners.
- The super hero art has no letters or digits, also not inside the small icons.
- The icon is still clear at 16, 24 and 32 pixels.
- The first screenshot explains the app by itself.

If the app itself shows a bug, report it to the user. Do not hide it by editing the picture. Pick another screen or fix the app if asked.

### Step 8. Write the listing text

Write `MICROSOFT-STORE-DETAILS.txt` with everything the form asks for, ready to paste. Mark what only the user can supply with `[YOU]` and what is not settled with `[CHECK]`.

| Part | Limit | Notes |
| --- | --- | --- |
| Product name | | The same name as in other stores, and one backup |
| Short description | 1,000; keep it under 270 | Not the same text as the description |
| Description | 10,000 | Plain text. Most important things first, short headed parts |
| Product features | 20 lines of 200 | The Store adds the bullets |
| Screenshot captions | 200 each | One per screenshot, in order |
| Search terms | as the form says | Words people type. No competitor names |
| Properties | | Category, privacy policy URL, website, support contact, system requirements |
| Price, markets, age rating | | Suggested answers for the questionnaire |
| Notes for certification | | How to test the app, what needs the internet, why it needs each special permission |
| Before you submit | | A checklist of what is still open |

Open the privacy policy page and read it. It must cover this Windows app and must not contradict the listing.

### Step 9. Hand over

- Write a short `README.md` in the folder: which file goes in which field, and how to run it again.
- Stop the test app, and delete its test data folder and temporary files. Delete only what you made.
- Tell the user what is still open. Do not upload, commit or push unless asked.

---

## 5. The kit

### File: `package.json`

```json
{
  "private": true,
  "type": "module",
  "dependencies": { "playwright-core": "^1.50.0" }
}
```

### File: `.gitignore`

```text
node_modules/
```

### File: `src/app.mjs`

```js
// Everything that changes from app to app. *Asterisks* mark the one accent word of a line.
export const APP = {
  name: "App name",
  promise: "*One* short promise.",
  note: "a handwritten aside",
  mark: "mark.svg",
};

// File name, captures from raw/ (a comma puts small windows side by side), title, subtitle.
export const SHOTS = [
  ["01-home", "home", "The main *promise*", "One factual line about it"],
  ["02-dark", "dark", "Day *or* night", "A dark theme that follows Windows"],
];

// Backgrounds of the small icon tiles, from the app's palette.
export const TILES = ["#f3c9c0", "#f4d58f", "#cfe3c4", "#c8dcef", "#dccfe8", "#f1d9b8"];

export const RUN = {
  kind: "webview2", // "webview2" (Tauri and other WebView2 apps), "electron" or "web"
  start: "D:/build/debug/app.exe", // the program, or the address for "web"
  samples: ".", // folder with the sample files
  realData: "C:/Users/<user>/AppData/Roaming/com.example.app", // the installed app's data: must not change
  testData: "C:/Users/<user>/AppData/Roaming/com.example.app.shots", // appears when the test build runs
  ready: "Some text on the first screen",
};
```

### File: `src/theme.css`

```css
/* The look of every image. Put the app's own colours and fonts here. */
:root {
  --paper: #f6f4ec; /* background */
  --dot: rgba(34, 33, 38, 0.09); /* dot grid on the background; transparent to leave it out */
  --ink: #222126; /* text, frames */
  --soft: #535157; /* subtitles */
  --accent: #3d6189; /* the one accent word */
  --highlight: #c8dcef; /* marker stroke behind it */
  --plate: #f4d58f; /* the icon's background */
  --shadow: rgba(34, 33, 38, 0.15);
}
@font-face { font-family: "Display"; src: url("fonts/display.woff2") format("woff2"); font-weight: 100 900; }
@font-face { font-family: "Hand"; src: url("fonts/hand.woff2") format("woff2"); font-weight: 100 900; }
* { margin: 0; padding: 0; box-sizing: border-box; }
html, body { width: 100vw; height: 100vh; overflow: hidden; }
body {
  position: relative; background: var(--paper); color: var(--ink); font-family: "Display";
  background-image: radial-gradient(var(--dot) 2.2px, transparent 2.6px); background-size: 28px 28px;
}
h1, .name, .line, .note { position: absolute; white-space: nowrap; line-height: 1; }
h1, .name { font-weight: 800; letter-spacing: -0.045em; }
.line { font-weight: 700; letter-spacing: -0.03em; }
.note { font-family: "Hand"; font-weight: 600; color: var(--soft); }
em { font-style: normal; color: var(--accent); }
h1 em { background: linear-gradient(transparent 62%, var(--highlight) 62%, var(--highlight) 92%, transparent 92%); }
.sub { position: absolute; white-space: nowrap; font-weight: 500; letter-spacing: -0.01em; line-height: 1.25; color: var(--soft); }
.tile {
  position: absolute; display: grid; place-items: center; width: var(--s); height: var(--s); border-radius: calc(var(--s) * 0.26);
  border: calc(var(--s) * 0.028) solid var(--ink); box-shadow: calc(var(--s) * 0.055) calc(var(--s) * 0.055) 0 var(--shadow);
}
.tile svg { width: 58%; height: 58%; color: var(--ink); }
```

### File: `src/shot.html`

```html
<!doctype html>
<!-- One screenshot, 1920x1080 CSS pixels: captures of the app under a caption.
     ?img=home or img=a,b for small windows side by side; t=title with *one* accent word; s=subtitle -->
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <link rel="stylesheet" href="theme.css" />
    <style>
      h1 { left: 128px; top: 50px; font-size: 88px; }
      .sub { left: 132px; top: 152px; font-size: 34px; }
      #wins { position: absolute; left: 128px; width: 1664px; top: 220px; display: flex; justify-content: center; gap: 72px; }
      .win { border: 4px solid var(--ink); border-radius: 18px; overflow: hidden; background: var(--paper); box-shadow: 16px 16px 0 var(--shadow); }
      .win img { display: block; width: 100%; }
    </style>
  </head>
  <body>
    <h1 id="t" data-max="1664"></h1>
    <p class="sub" id="s" data-max="1660"></p>
    <div id="wins"></div>
    <script>
      const q = new URLSearchParams(location.search);
      const esc = (x) => x.replace(/&/g, "&amp;").replace(/</g, "&lt;");
      document.getElementById("t").innerHTML = esc(q.get("t") || "").replace(/\*([^*]+)\*/g, "<em>$1</em>");
      document.getElementById("s").textContent = q.get("s") || "";
      const imgs = (q.get("img") || "").split(",");
      document.getElementById("wins").innerHTML = imgs
        .map((i) => `<div class="win" style="width:${imgs.length > 1 ? 640 : 1664}px"><img src="../raw/${esc(i)}.png" alt=""></div>`)
        .join("");
    </script>
  </body>
</html>
```

### File: `src/art.html`

```html
<!doctype html>
<!-- ?kind=hero     16:9 super hero art: no text and no app screens (Microsoft's rule), the subject in the centre
     ?kind=feature  the titled graphic for the website and social posts
     ?kind=poster   2:3 poster art: name and subject in the top two thirds
     ?kind=mark&w=&h=&k=&r=  the mark on its plate: k scales the drawing, r rounds the corners -->
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <link rel="stylesheet" href="theme.css" />
    <style>
      .panel { position: absolute; background: var(--plate); border: 6px solid var(--ink); border-radius: 44px; box-shadow: 20px 20px 0 var(--shadow); display: grid; place-items: center; }
      .panel img { width: 80%; height: 80%; object-fit: contain; }
      body.mark { background: none; }
      #plate { position: absolute; inset: 0; background: var(--plate); display: grid; place-items: center; }
      #plate img { object-fit: contain; }
    </style>
  </head>
  <body>
    <script src="../raw/app.js"></script>
    <script>
      const q = new URLSearchParams(location.search);
      const kind = q.get("kind");
      document.body.className = kind;
      const esc = (x) => x.replace(/&/g, "&amp;").replace(/</g, "&lt;");
      const accent = (x) => esc(x).replace(/\*([^*]+)\*/g, "<em>$1</em>");
      const mark = `<img src="${APP.mark}" alt="">`;
      const tile = (i, x, y, s) =>
        ICONS.length
          ? `<div class="tile" style="--s:${s}px;background:${TILES[i % TILES.length]};left:${x - s / 2}px;top:${y - s / 2}px;transform:rotate(${((i * 37) % 9) - 4}deg)">${ICONS[i % ICONS.length]}</div>`
          : "";
      let html = "";
      if (kind === "hero") {
        let i = 0;
        for (let r = 0; r < 6; r++)
          for (let c = 0; c < 10; c++)
            if (!(r > 0 && r < 4 && c > 2 && c < 7)) html += tile(i++, 96 + c * 192, 108 + r * 192, 132);
        html += `<div class="panel" style="left:596px;top:226px;width:728px;height:536px">${mark}</div>`;
      } else if (kind === "feature") {
        html = `<div class="panel" style="left:190px;top:260px;width:560px;height:560px">${mark}</div>
          <div class="name" data-max="1000" style="left:830px;top:318px;font-size:196px">${esc(APP.name)}</div>
          <div class="line" data-max="980" style="left:840px;top:562px;font-size:76px">${accent(APP.promise)}</div>
          <div class="note" data-max="980" style="left:842px;top:676px;font-size:74px">${esc(APP.note)}</div>`;
      } else if (kind === "poster") {
        html = `<div class="panel" style="left:60px;top:56px;width:600px;height:436px;border-width:5px">${mark}</div>
          <div class="name" data-max="600" style="left:60px;top:530px;font-size:121px">${esc(APP.name)}</div>
          <div class="line" data-max="590" style="left:66px;top:666px;font-size:41px">${accent(APP.promise)}</div>`;
        for (let i = 0; i < 15; i++) html += tile(i, 112 + (i % 5) * 124, 812 + Math.floor(i / 5) * 124, 88);
      } else {
        const [w, h, k, r] = ["w", "h", "k", "r"].map((x) => Number(q.get(x)));
        const s = Math.min(w, h) * k;
        html = `<div id="plate" style="border-radius:${r}px">${mark.replace("<img", `<img style="width:${s}px;height:${s}px"`)}</div>`;
      }
      document.body.insertAdjacentHTML("beforeend", html);
    </script>
  </body>
</html>
```

### File: `src/capture.mjs`

```js
// Takes raw/*.png and screenshots-plain/*.png from the running app. Run from store-assets/:
//   node src/capture.mjs              every state
//   node src/capture.mjs home dark    only these
// The program must be a build with its own data folder, so the user's data stays out of it.
import { Buffer } from "node:buffer";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import process from "node:process";
import { chromium } from "playwright-core";
import { RUN } from "./app.mjs";

const PORT = 9333;
const web = RUN.kind === "web";
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/** Size and time of every file in the installed app's data folder. */
const stamp = () =>
  web || !existsSync(RUN.realData)
    ? ""
    : readdirSync(RUN.realData, { recursive: true })
        .map((f) => {
          const s = statSync(join(RUN.realData, f), { throwIfNoEntry: false });
          return s?.isFile() ? `${f} ${s.size} ${s.mtimeMs}` : "";
        })
        .join("\n");

let app, b;
const stop = async (why) => {
  app?.kill();
  if (web) await b?.close();
  if (why) console.error(why);
  process.exit(why ? 1 : 0);
};
/** Starts the program; with files, hands them over the way Explorer does. */
const run = (args = []) =>
  spawn(RUN.start, RUN.kind === "electron" ? [`--remote-debugging-port=${PORT}`, ...args] : args, {
    cwd: RUN.samples,
    stdio: "ignore",
    env: {
      ...process.env,
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${PORT} --disable-renderer-backgrounding --disable-backgrounding-occluded-windows`,
    },
  }).on("error", (e) => stop(e.message));

if (!web && (!RUN.realData || !RUN.testData || RUN.realData === RUN.testData))
  await stop("Set RUN.realData and RUN.testData in app.mjs to two different folders.");
const untouched = stamp();
if (web) {
  b = await chromium.launch({ channel: "msedge" });
  await (await b.newPage()).goto(RUN.start);
} else {
  if (await fetch(`http://127.0.0.1:${PORT}/json/version`).catch(() => null))
    await stop(`Port ${PORT} is in use by another program.`);
  app = run();
  for (let i = 0; !b; i++)
    b = await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`).catch((e) => (i > 40 ? stop(e.message) : wait(300)));
}
const pages = () => b.contexts().flatMap((c) => c.pages());
while (!pages().length) await wait(200);
const p = pages()[0];
p.setDefaultTimeout(8000);
await p
  .getByText(RUN.ready)
  .first()
  .waitFor()
  .catch(() => stop(`"${RUN.ready}" did not appear.`));
if (stamp() !== untouched) await stop("This build uses the installed app's data. Stopped.");
if (!web && !existsSync(RUN.testData))
  await stop(`${RUN.testData} did not appear. Wrong path in app.mjs, or this build uses the installed app's data. Stopped.`);

/** One picture of a page at a chosen size, without moving the real window. */
async function shot(page, w, h, dpr) {
  const c = await page.context().newCDPSession(page);
  await c.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: dpr, mobile: false });
  await wait(350);
  const { data } = await c.send("Page.captureScreenshot", { format: "png" });
  return Buffer.from(data, "base64");
}
mkdirSync("raw", { recursive: true });
mkdirSync("screenshots-plain", { recursive: true });
/** One state, twice: wide for the captioned image, 16:9 at 4K for the plain one. */
async function snap(name, plain) {
  await p.mouse.move(2, 690); // a resting pointer would highlight a row
  await p.evaluate(() => document.querySelector("dialog[open]") || document.activeElement?.blur?.());
  await wait(400);
  writeFileSync(`raw/${name}.png`, await shot(p, 1456, 700, 2.5));
  writeFileSync(`screenshots-plain/${plain}.png`, await shot(p, 1536, 864, 2.5));
  await shot(p, 1456, 700, 1);
  console.log(name);
}

// One function per screen. Patterns that worked for Toolbench:
//   go to a page      await p.evaluate(() => (location.hash = "/tool/emi-calculator"));
//   open files        run(["Snow peaks.jpg"]);
//   press a button    await p.getByRole("button", { name: /^Compress/ }).click();
//   wait for a result await p.getByText("After", { exact: true }).first().waitFor({ timeout: 90000 });
//   a second window   const q = pages().find((x) => x !== p); writeFileSync("raw/small.png", await shot(q, 500, 620, 3));
const STATES = {
  async home() {
    await wait(1500);
    await snap("home", "01-home");
  },
  async dark() {
    const colours = () =>
      p.evaluate(() =>
        [...document.querySelectorAll("html, body, body > *, body > * > *")]
          .map((e) => getComputedStyle(e).color + getComputedStyle(e).backgroundColor)
          .join(),
      );
    const light = await colours();
    // Works only if the app follows Windows. Otherwise press the app's own theme button here, and again at the end.
    await p.emulateMedia({ colorScheme: "dark" });
    await wait(1500);
    if (light === (await colours())) throw new Error("the app did not turn dark");
    await snap("dark", "02-dark");
    await p.emulateMedia({ colorScheme: null });
  },
};

const only = process.argv.slice(2);
let failed = 0;
for (const [name, take] of Object.entries(STATES)) {
  if (only.length && !only.includes(name)) continue;
  try {
    await take();
  } catch (e) {
    failed++;
    console.error("FAILED", name, e.message.split("\n")[0]);
    await p.keyboard.press("Escape");
  }
}
if (stamp() !== untouched) await stop("WARNING: the installed app's data changed while this ran.");
await stop(failed ? `${failed} failed` : "");
```

### File: `src/make.mjs`

```js
// Renders every image from raw/ and app.mjs. Run from store-assets/:
//   node src/make.mjs            all images
//   node src/make.mjs hero 03-   only those whose path contains one of the words
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright-core";
import { APP, SHOTS, TILES } from "./app.mjs";

for (const d of ["raw", "screenshots", "hero", "store-logos"]) mkdirSync(d, { recursive: true });
const icons = existsSync("src/icons")
  ? readdirSync("src/icons")
      .filter((f) => f.endsWith(".svg"))
      .map((f) => readFileSync(`src/icons/${f}`, "utf8").replace(/^[\s\S]*?(?=<svg)/, ""))
  : [];
writeFileSync(
  "raw/app.js",
  `/* Generated by src/make.mjs. */\nconst APP = ${JSON.stringify(APP)}, TILES = ${JSON.stringify(TILES)}, ICONS = ${JSON.stringify(icons)};\n`,
);

const url = (f, q) => `${pathToFileURL(resolve("src", f)).href}?${new URLSearchParams(q)}`;
const art = (path, w, h, dpr, q) => ({ path, w, h, dpr, url: url("art.html", q), clear: q.kind === "mark" });
const mark = (path, w, h, dpr, k, r = 0) => art(path, w, h, dpr, { kind: "mark", w, h, k, r });
const JOBS = [
  ...SHOTS.map(([stem, img, t, s]) => ({
    path: `screenshots/${stem}.png`,
    w: 1920,
    h: 1080,
    dpr: 2,
    url: url("shot.html", { img, t, s }),
  })),
  art("hero/super-hero-3840x2160.png", 1920, 1080, 2, { kind: "hero" }),
  art("hero/super-hero-1920x1080.png", 1920, 1080, 1, { kind: "hero" }),
  art("hero/feature-graphic-1920x1080.png", 1920, 1080, 1, { kind: "feature" }),
  art("store-logos/poster-1440x2160.png", 720, 1080, 2, { kind: "poster" }),
  art("store-logos/poster-720x1080.png", 720, 1080, 1, { kind: "poster" }),
  mark("store-logos/box-art-2160x2160.png", 1080, 1080, 2, 0.74),
  mark("store-logos/box-art-1080x1080.png", 1080, 1080, 1, 0.74),
  mark("store-logos/app-tile-icon-300x300.png", 300, 300, 1, 0.74),
  // Masters for the package icons; finish.py makes every size from these.
  mark("raw/plate.png", 1240, 1240, 1, 0.74),
  mark("raw/plate-round.png", 1024, 1024, 1, 0.8, 200),
  mark("raw/plate-wide.png", 1240, 600, 1, 0.76),
];

const only = process.argv.slice(2);
const todo = JOBS.filter((j) => !only.length || only.some((o) => j.path.includes(o)));
const b = await chromium.launch({ channel: "msedge", args: ["--disable-lcd-text"] }); // no colour fringes on text
const work = async () => {
  for (let j; (j = todo.shift());) {
    const p = await b.newPage({ viewport: { width: j.w, height: j.h }, deviceScaleFactor: j.dpr });
    p.on("pageerror", (e) => console.error(j.path, e.message));
    await p.goto(j.url);
    // Fails when a font or a picture is missing, then shrinks any line that is too long for its place.
    await p
      .evaluate(async () => {
        const need = (load, name) => load.catch(() => Promise.reject(new Error(`cannot load ${name}`)));
        await Promise.all([...document.fonts].map((f) => need(f.load(), `the font "${f.family}"`)));
        await Promise.all([...document.images].map((i) => need(i.decode(), i.src)));
        for (const e of document.querySelectorAll("[data-max]")) {
          const size = parseFloat(getComputedStyle(e).fontSize);
          const fits = Number(e.dataset.max) / e.getBoundingClientRect().width;
          if (fits < 1) e.style.fontSize = `${size * fits}px`;
        }
      })
      .catch((e) => {
        throw new Error(`${j.path}: ${e.message}`);
      });
    await p.screenshot({ path: j.path, omitBackground: j.clear });
    await p.close();
    console.log(j.path);
  }
};
try {
  await Promise.all([work(), work(), work()]);
} finally {
  await b.close();
}
```

### File: `src/finish.py`

```python
"""Makes the Store images upload-ready: RGB without alpha, compressed, every size checked. Also makes the package icons
and the contact sheet. Run from store-assets/ after node src/make.mjs."""
import glob
import os
import shutil
from concurrent.futures import ProcessPoolExecutor
from PIL import Image, ImageDraw

LIMIT = 50 * 1000 * 1000  # Partner Center: 50 MB an image
WANT = {
    "screenshots/*.png": (3840, 2160),
    "screenshots-plain/*.png": (3840, 2160),
    "hero/super-hero-3840x2160.png": (3840, 2160),
    "hero/*1920x1080.png": (1920, 1080),
    "store-logos/poster-1440x2160.png": (1440, 2160),
    "store-logos/poster-720x1080.png": (720, 1080),
    "store-logos/box-art-2160x2160.png": (2160, 2160),
    "store-logos/box-art-1080x1080.png": (1080, 1080),
    "store-logos/app-tile-icon-300x300.png": (300, 300),
}
SCALES = (100, 125, 150, 200, 400)
TILES = {"Square44x44Logo": (44, 44), "Square71x71Logo": (71, 71), "Square150x150Logo": (150, 150),
         "Square310x310Logo": (310, 310), "Wide310x150Logo": (310, 150), "StoreLogo": (50, 50)}
TARGETS = (16, 20, 24, 30, 32, 36, 40, 48, 60, 64, 72, 80, 96, 256)


def finish(job):
    path, size = job
    im = Image.open(path).convert("RGB")
    assert im.size == size, (path, im.size)
    im.save(path, compress_level=9)
    assert os.path.getsize(path) < LIMIT, path
    return f"{path} {size[0]}x{size[1]} {os.path.getsize(path) / 1e6:.2f} MB"


def package_icons():
    shutil.rmtree("package-icons", ignore_errors=True)
    os.makedirs("package-icons")
    square, wide = (Image.open(f"raw/{n}.png").convert("RGB") for n in ("plate", "plate-wide"))
    rounded = Image.open("raw/plate-round.png").convert("RGBA")
    n = 0
    for name, (w, h) in TILES.items():
        for s in SCALES:
            # Windows rounds half up: 71 at 150 % is 107.
            size = (int(w * s / 100 + 0.5), int(h * s / 100 + 0.5))
            (wide if w > h else square).resize(size, Image.LANCZOS).save(f"package-icons/{name}.scale-{s}.png", optimize=True)
            n += 1
    for t in TARGETS:
        for form in ("", "_altform-unplated", "_altform-lightunplated"):
            rounded.resize((t, t), Image.LANCZOS).save(f"package-icons/Square44x44Logo.targetsize-{t}{form}.png", optimize=True)
            n += 1
    return n


def contact_sheet(files, out, cols=4, w=640):
    ims = [Image.open(f).convert("RGB") for f in files]
    ims = [i.resize((w, round(w * i.height / i.width)), Image.LANCZOS) for i in ims]
    rows = [list(zip(files, ims))[k : k + cols] for k in range(0, len(ims), cols)]
    sheet = Image.new("RGB", (cols * (w + 16) + 16, sum(max(i.height for _, i in r) + 40 for r in rows) + 16), "#55534f")
    draw, y = ImageDraw.Draw(sheet), 16
    for r in rows:
        for c, (f, i) in enumerate(r):
            draw.text((16 + c * (w + 16), y), f, fill="#fff", font_size=16)
            sheet.paste(i, (16 + c * (w + 16), y + 24))
        y += max(i.height for _, i in r) + 40
    sheet.save(out, compress_level=9)


if __name__ == "__main__":
    jobs = [(f.replace("\\", "/"), size) for g, size in WANT.items() for f in sorted(glob.glob(g))]
    missing = [g for g in WANT if not glob.glob(g)]
    assert not missing, f"missing: {missing}"
    shots = len(glob.glob("screenshots/*.png"))
    assert shots <= 10, "Partner Center takes up to 10 desktop screenshots"
    if shots < 4:
        print("NOTE: Microsoft advises at least 4 screenshots, there are", shots)
    with ProcessPoolExecutor(4) as pool:
        print(*pool.map(finish, jobs), sep="\n")
    print(package_icons(), "package icons")
    contact_sheet([f for f, _ in jobs if not any(x in f for x in ("plain", "1080x1080", "720x", "super-hero-19"))], "contact-sheet.png")
```

---

## 6. What went wrong the first time

| Problem | What to do |
| --- | --- |
| A patched copy of the installed app still opened the user's real data | Build with another identifier, set both folders in `RUN`, and check that the test folder appears |
| Text in the images had coloured edges | Edge needs `--disable-lcd-text` (already in `make.mjs`) |
| A row was highlighted by the resting mouse pointer | `snap` moves the pointer away first |
| The app ignored Windows' dark setting | Press the app's own theme button in the `dark` state |
| Thumbnails were missing on the main screen | Wait longer before `snap`; 2.5 seconds was enough |
| Small icons in the hero art had letters in them ("PDF", "1") | Pick icons without letters or digits |
| A caption gave the wrong count for a group | Take every number from the code and compare it with the picture |
| A chart screen showed raw code because of an app bug | Another screen was used and the bug was reported |
| The first feature graphic could not be used as super hero art | Microsoft allows no text there, so there are two graphics |
| The privacy page covered only the Android app and mentioned ads | Read the live page before calling the listing ready |
| The listing described a feature the Store package did not have yet | Mark it `[CHECK]`, and say which screenshot and paragraph to leave out |
