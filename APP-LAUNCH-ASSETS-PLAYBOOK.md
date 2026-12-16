# App launch assets playbook

Paste-ready prompts for Claude Code that make the same launch kit OffScan and Ink Gallery got:

1. Launch video (landscape, 4K)
2. YouTube package: title, description, chapters, tags, thumbnail
3. Instagram Reel: 30 s vertical cut, cover, caption, hashtags
4. Play Store screenshots: phone, 7-inch tablet, 10-inch tablet

Written 2026-11-29 from the real OffScan files (`launch-video/`, `reel-video/`, `youtube/`,
`play-store/`, `brand/`) and the Ink Gallery film (`GalleryAppResearch/LaunchVideo/film/`).

---

## Part 1. How the OffScan assets were made

### The key idea: no emulator, no screen recording
Claude did not run the app or record its screen. It read the app's **Jetpack Compose source** and
rebuilt each screen as **HTML + CSS + SVG** that looks like the app:

| From the app source | Became |
|---|---|
| `ui/Theme.kt` colours, type scale (sp sizes) | CSS variables and text classes in `assets/lib/app.css` |
| `res/font/*.ttf` (Shantell Sans, Schibsted Grotesk) | `@font-face` files in `assets/fonts/` |
| `res/drawable/ph_*.xml` vector icons (Phosphor) | SVG path data in `assets/lib/icons.js` |
| `ui/Sketch.kt` (wobbly hand-drawn lines, hatching), `ui/Mascot.kt`, logo geometry | JS drawing kit `assets/lib/ink.js` (same seeds, same `java.util.Random`, so lines wobble the same way as in the app) |
| `HomeScreen.kt`, `ToolsScreen.kt`, `ExportScreen.kt` ... layouts | Screen builders in `assets/lib/screens.js` (sizes in dp, 1 dp = 1 px) |
| `context/features.md` | The only source of on-screen claims (shipped features only) |

The rebuilt screens sit inside a drawn phone (412 x 900 dp screen). Because they are HTML, they are
sharp at 4K, and every tap, scroll, filter swap or progress bar can be animated with GSAP. Example
content (a marksheet, file names) is made up but realistic.

**Ink Gallery** used the same method: screens rebuilt at 2.1 px per dp from `Theme.kt`, `Sketch.kt`,
the app fonts and the Phosphor icon paths. Photos came from free Unsplash images (via picsum.photos).

### Tools, skills and plugins used

| Job | Tool / skill |
|---|---|
| Video framework | **HyperFrames** (by HeyGen): each scene is an HTML file with a paused GSAP timeline registered on `window.__timelines`; the CLI previews, checks and renders it to MP4. Run with `npx hyperframes@<version>` (OffScan pinned `0.8.216`). |
| Claude Code skills | `/hyperframes` (render contract, story, motion, look, review), `/hyperframes-cli` (init, check, snapshot, render), `/hyperframes-registry` (ready-made blocks), `/media-use` (music, sound effects, mixing) |
| Alternative video path | `/brag-slim`: own 60-line HTML player + `playwright-core` Chromium frame capture + numpy-synthesised music + ffmpeg. Used for OffScan's 90 s cut in `brag-output/`. Works fully offline. |
| Animation | GSAP 3 (CDN `gsap@3.14.2`), eases: `expo.out` / `power4.out` arrivals, `power2.inOut` camera moves, `power3.in` exits, `back.out(1.6)` springs |
| Music | OffScan: local **MusicGen-small** (CC-BY-NC weights, so not for paid ads) and, for the 90 s cut, a **numpy synth** score (FM mallets, pad, bass, drums, 120 bpm, F major, every cut on a beat). Ink Gallery: no music, sound effects only. |
| Sound effects | HyperFrames bundled library (click, pop, whoosh, riser, chime; Pixabay licence) + CC0 sounds from Freesound/Openverse (shutter, pencil scribble). All listed in `CREDITS.md`. |
| Still images (thumbnail, screenshots, feature graphic, icon) | An HTML page per layout, screenshotted by **headless Microsoft Edge** (`--headless=new --screenshot --force-device-scale-factor=2/3 --virtual-time-budget=8000`), then downscaled with **Python Pillow** (LANCZOS). Script: `play-store/src/make_shots.py`. |
| Channel logo | `/logo-creator` skill, logo hand-drawn in SVG (no image-generation API key needed) |
| Copy (titles, captions) | Written from `context/features.md`; `/humanizer` can strip AI-sounding phrasing |
| Mux | `ffmpeg -framerate 30 -i frames/f_%05d.png -i audio/mix.wav -af volume=-1.7dB -c:v libx264 -crf 16 -pix_fmt yuv420p -c:a aac -b:a 192k out.mp4` (about -14 LUFS) |

### Files each asset produced (OffScan)

| Asset | Folder | Key files |
|---|---|---|
| Launch film, 100 s, 3840x2160, 30 fps | `launch-video/` (gitignored) | `STORYLINES.md` (3 options, one picked), `SPEC.md` (look, motion, shot list, banned list, QA seconds), `index.html` (root timeline), `compositions/s1..s11.html`, `assets/lib/*.js`, `CREDITS.md`, `renders/offscan-launch-4k.mp4` |
| Reel, 30 s, 1080x1920 | `reel-video/` (gitignored) | `tools/verticalize.py` (turns landscape phone scenes into 9:16), `assets/brand/google-play-badge.png`, `renders/offscan-reel-30s-1080x1920.mp4` |
| YouTube thumbnail | `youtube/` | `src/thumbnail.html`, `thumbnail-1280x720.png/.jpg`, `thumbnail-1920x1080.png/.jpg` |
| Play screenshots | `play-store/` | `src/capture.html`, `src/shot.html`, `src/shot-wide.html`, `src/make_shots.py`, `phone-screenshots/`, `tablet-7in/`, `tablet-10in/` |
| Instagram copy | `brand/pocketforge-instagram.txt` | bio, safe zones, posts, captions, hashtags |

### Why the order matters
The launch video is built first because it creates the rebuilt screens (`assets/lib/`). The reel,
the thumbnail and the Play screenshots all **reuse** those screens:

```
launch-video (screens.js, app.css, icons.js, ink.js, scenes)
   ├── reel-video     (copies the phone scenes, reframes them 9:16, plays them faster)
   ├── youtube/thumbnail.html   (uses play-store/raw/01-camera.png)
   └── play-store/make_shots.py (capture.html seeks a scene to second t and grabs the phone screen)
```

So run the prompts in this order: **1, then 4, then 2, then 3**. (4 makes `play-store/raw/`, which
the thumbnail in 2 uses.)

### What you need on the machine
- Node.js (for `npx hyperframes`), internet once for npm and the GSAP CDN
- Python 3 with Pillow (and numpy if the music is synthesised)
- ffmpeg on PATH
- Microsoft Edge (headless screenshots). Path on Windows: `C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`
- Claude Code skills: `hyperframes`, `hyperframes-cli`, `hyperframes-registry`, `media-use`; optional `brag-slim`, `logo-creator`, `humanizer`

### Lessons learned (already written into the prompts)
- Text measured in `document.fonts.ready` reads 0 px when the scene host is still hidden. Show the host while measuring, or measure on the first visible frame.
- No long black frame at a cut. In OffScan the scan-tap "iris" first left about 2 s of black; the cut was moved so it lands straight on the camera scene.
- The mascot must never sit half behind the phone. Put it in front (higher z-index), fully in frame.
- A plain flat background felt empty. A subtle living backdrop (drifting dot grid + faint doodles at 16-32 % opacity) fixed it.
- The HyperFrames plugin pinned a CLI version that was not on npm. Pin a version that `npm view hyperframes versions` actually lists.
- MusicGen-small weights are CC-BY-NC. Swap the bed for a licensed or self-synthesised track before paid ads.
- The Google Play badge must be Google's official PNG, unaltered (fade and small rise only), with the line "Google Play and the Google Play logo are trademarks of Google LLC."
- Tablet screenshots showed the phone layout because OffScan has no tablet layout. If an app has one, rebuild the tablet screens at tablet dp sizes instead.
- Save the 7-inch and 10-inch screenshots in sibling folders. (In OffScan, `tablet-7in/` ended up inside `tablet-10in/`; move it back out before uploading.)

---

## Part 2. How to use the prompts

1. Open Claude Code **in the other app's repo**.
2. Copy the **App block** below, fill it in, and paste it at the top of each prompt.
3. Paste one prompt at a time, in the order 1, 4, 2, 3.
4. Each prompt ends with a review step. Watch the render, then ask for fixes in plain words
   ("the mascot covers the button at 0:31", "make the title land on the beat").

### App block (fill once, paste before every prompt)

```text
APP BLOCK
- App name: {{APP_NAME}}
- Repo path: {{APP_REPO}}            (for example C:\Users\yashd\Music\MyApp)
- Android source root: {{SRC_ROOT}}  (for example app/src/main/java/com/example/myapp)
- Play package id / link: {{PACKAGE_ID}} / https://play.google.com/store/apps/details?id={{PACKAGE_ID}}
- One-line promise: {{PROMISE}}      (for example "a gallery where nothing leaves your phone")
- Audience: {{AUDIENCE}}             (for example students, small shops, privacy-minded users)
- Mascot or hero object, if any: {{MASCOT}}   (for example "Panna, the paper mascot in ui/Mascot.kt", or "none")
- Brand / studio: PocketForge (YouTube channel PocketForge, GitHub PocketForgee)
- Facts I confirm: free? {{FREE_YES_NO}}; permissions {{PERMISSIONS}}; works offline? {{OFFLINE_YES_NO}}
- Features list file: {{FEATURES_FILE}} (for example context/features.md; if none, read the code)
- Things never to mention: {{BANNED_NAMES}} (competitor names, logos, unreleased features)
```

### Toolbench: the App block, filled in (2026-12-16)

```text
APP BLOCK
- App name: Toolbench (Play title "Toolbench: All-in-One Tools")
- Repo path: C:\Users\yashd\Music\Ultimate_Tool_Kit
- Source root: src/ (React 19 + TypeScript web UI in a Tauri 2 shell; Rust engine in crates/engine).
  NOT Jetpack Compose: the screens are real web pages, so they are screenshotted, not rebuilt.
- Play package id / link: not published yet (no live link; the end card shows the official badge only)
- One-line promise: "1,001 tools in one app. Nothing uploaded."
- Audience: everyone with a phone: students, office workers, small shops, creators, developers
- Mascot or hero object: the toolbox with a face, from design/logo/toolbench-icon.svg
- Brand / studio: PocketForge (YouTube channel PocketForge, GitHub PocketForgee)
- Facts I confirm: free? not stated (do not say "free"); permissions 10, none for tracking;
  works offline? 996 of the 1,001 Android tools (5 online tools: currency, DNS, breach check, HTTP, WebSocket);
  no account, no ads, no analytics (context/store-listing.md)
- Features list file: src/core/catalog.json (1,010 tools, 1,001 on Android, 21 groups) and context/store-listing.md
- Things never to mention: competitor apps and sites (jellykit included), "best", "#1", prices,
  Windows-only tools as Android features
```

### Toolbench changes to Prompt 1 (used for the launch video)

```text
[paste the Toolbench APP BLOCK]

Make the Toolbench launch video, following Prompt 1 with these changes:

- MUSIC: use the same background music as the SketchPlay trailer
  (C:\Users\yashd\Music\GamingApp&Web\SketchPlay\launch-video\tools\mix.py): the same 132 bpm bed
  (A minor, Am-F-C-G), the same sections, risers, booms and the one beat of silence. Keep the music
  identical and drop SketchPlay's game sound effects. Put synthesised UI ticks and whooshes on the cuts.
  So the film is also 100.0 s, 220 beats, and every cut lands on a beat.
- PACE: fast and dense. Flash through all 21 groups one by one (Images, PDF, Data, Developer,
  Text & writing, Media, Files, Design, Utilities, Finance, Business, Security, Social, Health,
  Student, Math, Productivity, Home & DIY, Kitchen, Travel, Device). Each group takes 3 beats and
  is a full frame in its own pastel, with its name, its real tool count and its real tool names
  and icons flashing on every half beat. Then show the main tools in a phone, then a montage of
  16 tool screens, 2 beats each (the 10 new tools included).
- SCREENS: no rebuild. Build the web UI (`vite build`), serve it, and take screenshots of the real
  screens with playwright-core + Microsoft Edge at 412x915 CSS px, DPR 3
  (launch-video/tools/shots.mjs). Text and calculator tools are run in the page, so their screens
  show real results. File tools show their real empty screens (the engine needs the phone).
- ICONS AND NUMBERS: from the app's own code (src/design/icons.ts, lookOf in
  src/design/toolIcon.ts, src/core/catalog.json), exported by launch-video/tools/export-data.ts.
- LOOK: tokens from src/design/tokens.css (paper #F6F4EC, ink #222126, accent #3D6189, the ten
  pastels), Inter and Caveat from src/design/fonts, the 1.5 px outline icons and the hard-shadow
  ink cards from src/ui/ui.css.
- OUTPUT: 3840x2160 at 60 fps (authored at 1920x1080, rendered with --resolution 4k --fps 60).
- No storyline stop: build storyline A straight away (the user said "go now").
```

---

## Prompt 1. Launch video

```text
[paste APP BLOCK here]

Make a launch video for this app, the same way the OffScan and Ink Gallery launch films were made.
Load the /hyperframes skill first (then /hyperframes-cli, /hyperframes-registry and /media-use as
needed) and follow its work loop.

METHOD (important)
- Do not use an emulator, a device or screen recordings. Rebuild the app's real screens in HTML,
  CSS and SVG from the Jetpack Compose source, so they are sharp at 4K and can be animated.
- Before writing any scene, read and port, into launch-video/assets/lib/:
  - app.css: colours, shapes, spacing and type scale from the theme files (Theme.kt, Color.kt,
    Type.kt or equivalent). Sizes in dp at 1 dp = 1 px on a 1920x1080 grid.
  - fonts: copy the app's res/font TTFs into assets/fonts and load them with @font-face.
  - icons.js: SVG path data converted from the app's res/drawable vector icons that the screens use.
  - a drawing kit (like OffScan's ink.js) if the app has a custom drawn style (wobbly lines,
    hatching, a mascot, the logo). Port the geometry from the Kotlin code, deterministic per seed.
  - screens.js: one builder function per screen used in the film (Home and the 4-6 screens that
    show the main features), with the real labels, layout and states from the Compose code.
    Example content can be made up but must look realistic. Put the phone screen at 412 x 900 dp
    inside a drawn phone body.
- Claims on screen: only features the app ships ({{FEATURES_FILE}}). Never invent features.
  Never use {{BANNED_NAMES}}.

PLAN FIRST (write these files, then show me STORYLINES.md and wait for my pick)
- launch-video/STORYLINES.md: 3 storylines (A, B, C). Each: device/form, what the viewer sees and
  feels, first 2 seconds, beats (hook > tension > reveal of the name/logo > proof of 4-6 features >
  payoff > claim > end card), look, sound. Mark your recommendation.
- After I pick, write launch-video/SPEC.md like OffScan's: GOAL (the one line the viewer remembers),
  OUTPUT (3840x2160, authored on a 1920x1080 grid with zoom: 2 per scene, 30 fps), TIME, LOOK
  (exact hex colours and fonts from the app; accent colour rationed to one word per title and the
  current selection), OBJECTS (phone, mascot, logo, props), MOTION (eases and durations), SHOTS
  (scene list with start-end seconds), BANNED, QA (the seconds to check).

BUILD
- Project in launch-video/ (add launch-video/ to .gitignore). Pin a hyperframes CLI version that
  exists on npm (check `npm view hyperframes versions`) in package.json scripts.
- One composition per scene in compositions/, root timeline in index.html. Scenes should chain:
  each shot ends on the thing that opens the next (a tap that grows into the next screen, etc.).
- Motion: arrivals expo.out / power4.out 0.5-0.8 s, camera moves power2.inOut 0.6-0.9 s, exits
  power3.in about 0.3 s, springs back.out(1.6). Titles land and hold still. Taps press like the
  app's own press feedback. No glow, particles, glass, gradients or a dark void unless the app's
  own theme uses them. No "Introducing" as the first word.
- Background: the app's background colour plus a subtle living backdrop (drifting dot grid or
  faint brand doodles at 16-32 % opacity), so the frame never feels empty.
- If there is a mascot: give it squash, stretch and anticipation; keep it fully in frame and in
  front of the phone, never half hidden behind it.
- End card: logo, app name, one-line promise, "Get it on Google Play" badge (Google's official PNG,
  unaltered) and the line "Google Play and the Google Play logo are trademarks of Google LLC."
- Length: about 60-100 s unless I say otherwise.

SOUND
- Music: first choice a bed synthesised in numpy (key and tempo picked to fit, every cut on a beat),
  so there is no licence question. If you use MusicGen or a downloaded track, record its licence.
- Sound effects only where something on screen causes them (tap = click, chip = pop, capture =
  shutter, reveal = riser/whoosh). Use the HyperFrames sound library or CC0 sounds.
- List every audio source and licence in launch-video/CREDITS.md. Target about -14 LUFS.

CHECK AND RENDER
- Measure text only after fonts load AND while the scene host is visible (hidden hosts measure 0 px).
- Run `npx hyperframes check` until it has 0 errors. Explain any warning you keep.
- Take snapshots at every QA second in SPEC.md and look at them: frame 0 is not blank, no black gap
  longer than 0.3 s at a cut, nothing important cropped, mascot clear of the phone, text readable.
- Render: `HYPERFRAMES_SKIP_SKILLS=1 npx -y hyperframes@<pinned> render --quality delivery
  --output renders/{{APP_NAME}}-launch-4k.mp4`. If the HyperFrames render fails, fall back to the
  /brag-slim method (own player page + playwright Chromium frame capture + ffmpeg mux).
- Write launch-video/REVIEW.md: creative calls, what you measured, the weakest shot.
- Tell me the MP4 path, its length, size and resolution, and how to open it in Studio
  (`cd launch-video && npx hyperframes preview`).
```

---

## Prompt 2. YouTube package (title, description, chapters, tags, thumbnail)

```text
[paste APP BLOCK here]

Make the YouTube package for the launch video in launch-video/renders/. Read launch-video/SPEC.md
(shot list and timings), launch-video/STORYLINES.md and {{FEATURES_FILE}} first. Only state
shipped facts. Do not write "free" unless the APP BLOCK confirms it.

1. youtube/youtube-copy.md with:
   - 5 title options, each under 70 characters, main keyword in the first 40 characters
     (for example "<App>: <what it does> on Android | <key promise>"). Mark your pick and why.
   - Description (YouTube allows 5,000 characters; only the first ~150 show before "more"):
     - Lines 1-2: the hook and the Play link.
     - A short paragraph on what the app does and who it is for.
     - A feature list (one line each, plain words, only shipped features).
     - Chapters taken from the SPEC shot list: first line exactly "0:00 ...", at least 3 chapters,
       each at least 10 seconds long, timestamps matching the rendered video.
     - Privacy / permissions line, links (Play, channel, GitHub), credits for music and sounds
       copied from launch-video/CREDITS.md, and the Google Play trademark line if the badge is shown.
     - 3 hashtags at the end (the first 3 appear above the title; never use more than 15).
   - Tags: 10-15 comma-separated tags, under 500 characters total.
   - A pinned comment (1-2 lines + Play link) and a 1-line community post.
   - Suggested upload settings: category (Science & Technology), not made for kids, language,
     end screen pointing to the channel, and the "altered or synthetic content" answer
     (No: the screens are a faithful rebuild of the real app UI, not AI-generated footage).
   Run the copy through the /humanizer skill (if installed) so it does not read as AI-written.

2. Thumbnail, made the OffScan way: youtube/src/thumbnail.html at 1280x720 CSS px, screenshotted
   with headless Edge at --force-device-scale-factor=2, downscaled with Pillow.
   - Layout: app background colour with a faint dot grid; brand mark + app name top-left; a huge
     2-line title of 3-5 words in the app's display font with ONE word in the accent colour and a
     soft highlight under it; 2-3 short "pills" (for example "No ads", "No watermark", "Offline");
     the phone on the right, tilted about 5 degrees, showing the app's best screen
     (play-store/raw/01-*.png if Prompt 4 ran, otherwise capture a scene frame from launch-video);
     the mascot (if any) overlapping the phone corner.
   - Must read at phone size: test by viewing it at 320 px wide. No more than ~6 words total.
   - Export youtube/thumbnail-1280x720.png and .jpg, plus 1920x1080 versions. Each file under 2 MB.
   - Show me the image.
```

---

## Prompt 3. Instagram Reel (video, cover, caption, hashtags)

```text
[paste APP BLOCK here]

Make a 30 second Instagram Reel (also usable as a YouTube Short and a Story) from the launch video,
the way OffScan's reel-video/ was made. Load /hyperframes first.

VIDEO
- New HyperFrames project reel-video/ (gitignored), 1080x1920, 30 fps, 30 s. Copy assets/lib,
  fonts and sfx from launch-video/.
- Story in 5-6 beats: hook in the first 1.5 s (the problem or the most striking screen, no logo
  intro) > name/logo reveal > 3 strongest feature moments > payoff > end card.
- Reuse the landscape phone scenes instead of rebuilding them: keep the 1920x1080 grid and frame it
  for 9:16 with one transform on the scene wrapper (OffScan used
  `transform: translate(-260px, 405px) scale(1.25)`, so the phone sits centred under a title band).
  Speed the scenes up with an outer GSAP timeline that tweens the inner timeline's playhead
  (`outer.fromTo(tl, {time: 0}, {time: innerEnd, duration: newDur, ease: "none"})`).
  Write this as a small script (like reel-video/tools/verticalize.py) that fails loudly if a
  pattern it replaces is not found.
- On-screen captions: one short title per beat (max ~6 words) in the app's display font, centred
  in a title band, plus an optional smaller note line. The reel has no voice-over, so the titles
  carry the message with the sound off. If you add a voice-over, add word-timed captions too.
- Instagram safe zones: keep all words and the badge out of the top ~220 px, the bottom ~420 px and
  ~120 px off the right edge (OffScan kept them inside y 168-1330).
- End card: logo, app name, the official Google Play badge PNG unaltered (fade + small rise only)
  and the Google trademark line.
- Music and effects: reuse the launch film's bed (trimmed to the beat) and effects. Note the bed's
  licence again in reel-video/CREDITS.md.
- Check: `npx hyperframes check` 0 errors; snapshots at 0, 1.5, 5, 10, 15, 20, 25, 29 s; nothing in
  the safe zones; mascot fully in frame and in front of the phone.
- Render to reel-video/renders/{{APP_NAME}}-reel-30s-1080x1920.mp4 (H.264, under 100 MB).

COVER
- reel-video/renders/cover-1080x1920.jpg: one strong frame with a 3-5 word title. Keep the title
  and the phone inside the centre 1080x1440 area (the profile grid crops to 3:4).

CAPTION FILE: brand/{{APP_NAME}}-reel-caption.md (or append to brand/pocketforge-instagram.txt)
- Caption: the point in the first line (only ~125 characters show before "more"), then 2-4 short
  lines on what the app does, then "Get it on Google Play: link in bio." Plain words, at most one
  emoji, only shipped facts, "free" only if confirmed.
- 3-5 hashtags (Instagram now limits them; 5 is the plan): 1-2 broad (#AndroidApps), 2-3 niche to
  the app's job (#DocumentScanner, #PhotoGallery ...), 1 value tag (#Privacy, #OfflineFirst).
- Alt text (1 sentence), a first comment, and 3 alternative hooks for A/B tests.
- Story version: same video, a "link" sticker note, and the top/bottom ~250 px kept clear.
- Posting checklist: share to feed on, cover chosen, music licence checked before any paid boost.
```

---

## Prompt 4. Play Store screenshots (phone, 7-inch tablet, 10-inch tablet)

```text
[paste APP BLOCK here]

Make the Google Play screenshots the way OffScan's play-store/ was made: from the launch film's
rebuilt screens, not from a device or emulator. Read launch-video/assets/lib and the compositions
first. If the launch video does not exist yet, build the screen kit (app.css, fonts, icons.js,
screens.js from the Compose source) as described in Prompt 1, without the film.

PIPELINE (play-store/src/, one command: `python src/make_shots.py`)
1. src/capture.html?c=<composition>&id=<scene id>&t=<seconds>: loads the launch film's libs, seeks
   that scene's GSAP timeline to second t, and shows ONLY the phone screen, 1080 px wide
   (412 dp x 2.62136 zoom), into play-store/raw/<stem>.png. Use states that show a feature at its
   best (edges found, filter applied, success tick), not mid-animation blurs.
2. src/shot.html?img=&t=&s=: phone, 1080x1920 CSS px rendered at scale 2 and downscaled to
   1080x1920. Caption at the top (title in the display font with *one word* in the accent colour,
   a subtitle line under it), the phone below in the app's drawn style.
3. src/shot-wide.html?img=&t=&s=: tablets, 1280x720 CSS px rendered at scale 3, caption on the
   left, phone on the right; downscaled to 1920x1080 -> tablet-7in/ and 2560x1440 -> tablet-10in/
   (sibling folders, not nested). If the app has a real tablet layout, rebuild the tablet screens
   at tablet dp sizes instead of showing the phone layout.
- Render with headless Edge: `msedge --headless=new --disable-gpu --hide-scrollbars
  --allow-file-access-from-files --force-device-scale-factor=<s> --window-size=<w>,<h>
  --virtual-time-budget=8000 --screenshot=<file> <file:/// url>`, then Pillow: convert to RGB (no
  alpha), resize with LANCZOS, save optimised PNG. Assert each output size and that each file is
  under 8 MB (aim for under 1 MB).
- A SHOTS list at the top of make_shots.py: stem, (composition, scene id, second), title, subtitle.

CONTENT
- 6-8 screenshots in story order: 01 is the core action with the main promise, then one feature
  per image, last one the "everything else" screen (tools, settings, library).
- Captions: title 3-5 words, subtitle under ~45 characters, only shipped facts, readable at
  thumbnail size. No "best", "#1", prices, ranking claims or competitor names (Play metadata policy).

PLAY REQUIREMENTS (check the current Play Console help page; these held in 2026)
- JPEG or 24-bit PNG, no alpha; each side 320-3840 px; long side at most 2x the short side;
  2-8 screenshots per device type; max 8 MB each.
- Phone 1080x1920 (9:16). 7-inch tablet 1920x1080. 10-inch tablet 2560x1440 (16:9).

ALSO (if missing)
- play-store/icon-512.png: launcher icon (res/drawable foreground) cropped to its visible area,
  512x512, full-bleed square (Play rounds the corners), 32-bit PNG.
- play-store/feature-graphic-1024x500.png: src/feature.html rendered at 2x and downscaled;
  logo + app name + one-line promise, nothing important in the outer 10 %.
- play-store/README.md: a table of Play Console field -> file -> size, and how to re-run.

Show me a contact sheet of all phone and tablet images when done, with their paths and sizes.
```

---

## Quick reference

| Asset | Size | Limit to remember |
|---|---|---|
| Launch video | 3840x2160, 30 fps (Ink Gallery used 60 fps) | YouTube: H.264, yuv420p, AAC 192k |
| YouTube thumbnail | 1280x720 (also 1920x1080) | JPG/PNG under 2 MB, readable at 320 px wide |
| YouTube title | under 70 chars (100 max) | keyword in the first 40 |
| YouTube description | first ~150 chars visible | chapters start at 0:00, 3+ chapters, 10 s+ each |
| Reel | 1080x1920, 30 s | text out of top 220 / bottom 420 / right 120 px |
| Reel cover | 1080x1920 | title inside the centre 1080x1440 |
| Instagram caption | first ~125 chars visible | 3-5 hashtags |
| Play phone screenshots | 1080x1920 | 2-8, PNG 24-bit or JPEG, max 8 MB |
| Play 7-inch tablet | 1920x1080 | same |
| Play 10-inch tablet | 2560x1440 | same |
| Play feature graphic | 1024x500 | |
| Play icon | 512x512 | 32-bit PNG |
