# Ultimate Tool Kit: Design System

**Status:** locked on 11 December 2026.
**Direction:** "Sketchbook". It combines jellykit's layout and Inter type with the paper, ink and pastels of AtmosSketch. The design was checked with unslop before it was built.
**Default theme:** **Light.** Dark is opt-in, and so is following the system setting.

Reference builds, which are the source of truth when this file and a screen disagree:

| File | What it is |
|---|---|
| `prototypes/06-sketchbook/index.html` | Windows home screen: sidebar, top bar, hero, file drop area and all 1,000 tools |
| `prototypes/07-android/app.html` | Android app: 11 screens, hash-routed, working compressor and PDF chain |
| `prototypes/07-android/index.html` | Gallery of every Android screen in a phone frame |
| `prototypes/shared/flow.js` | Icon set (`ICON`) and the session state every tool screen renders |

---

## 1. Direction

| | |
|---|---|
| **Product** | 1,000 everyday tools that run on your own PC or phone. Nothing is uploaded. |
| **Character** | Handy, calm, a little playful. |
| **World** | A notebook on a desk: warm paper, ink pen and pastel sticky notes. |
| **Bright element** | One per screen. Home has the file drop area with three hand-drawn papers. A tool has its result, such as the before/after bars or the PDF stack. Everything else stays quiet. |
| **Signature** | An ink outline with an offset paper shadow that **presses flat when tapped**. It is used only on things you press or drop onto. |

**The rule behind everything:** the frame around the content stays neutral, and colour lives in the content. Pastels mean something: a tool group, a file type, before and after. They are never decoration.

---

## 2. Colour

### 2.1 Tokens

> **2026-12-14 redesign (user-approved):** paper `#F6F4EC`, ink `#222126`, crisp white cards with thin warm borders (`#E2DCCD`), four more pastels (mint, periwinkle, apricot, slate) and a warm charcoal dark mode (`#1B1A1D`) with no navy or purple cast. §15 and `src/design/tokens.css` hold the current values; the table below is the original palette, kept for the roles.

| Token | Light (default) | Dark | Role |
|---|---|---|---|
| `--paper` | `#F7F2E8` | `#161A2E` | Page background, app bar, bottom bars |
| `--side` | `#F1EBDF` | `#12162A` | Desktop sidebar (one step darker than the page) |
| `--card` | `#FFFDF8` | `#1D2238` | Cards, inputs, sheets, dialogs |
| `--raised` | `#EFE8DA` | `#262C47` | Hover and pressed rows, the segmented-control track, disabled fills |
| `--ink` | `#2B2838` | `#ECE7F5` | Main text, the primary button fill (light theme), outlines |
| `--ink2` | `#575166` | `#BDB8D0` | Secondary text: descriptions, meta, paragraphs under headings |
| `--ink3` | `#6E6878` | `#A29EB8` | Muted text and **every icon**: counts, captions, placeholders |
| `--line` | ink at 10% | ink at 9% | Dividers inside cards |
| `--line2` | ink at 16% | ink at 15% | Card and input borders, keycaps |
| `--outline` | ink at 86% | ink at 62% | Signature ink outline |
| `--shadow` | ink at 13% | `rgba(0,0,0,.45)` | Signature offset shadow |
| `--accent` | `#4A6F96` | `#BBD2EC` | Links, focus ring, "Show all", the one selected item |
| `--hl` | `#B7CFE6` | `#34466A` | Marker highlight behind a key headline word |
| `--ok` | `#3F6B3F` | `#B8D8AA` | Success text, the "Works offline" dot |
| `--bad` | `#B4473A` | `#E89384` | Errors and destructive buttons |
| `--btn-bg` / `--btn-fg` | `#2B2838` / `#FFFDF8` | `#ECE7F5` / `#161A2E` | Primary button |

### 2.2 Pastels (content colour only)

| Token | Light | Dark | Means |
|---|---|---|---|
| `--p-blue` | `#B7CFE6` | `#9BBADB` | Images, photos; also the Search tab key |
| `--p-peach` | `#F2C2AC` | `#E8AE95` | PDF; "Before" bar |
| `--p-sage` | `#BBD2AE` | `#A2C192` | Data, sheets; "After" bar, saving chips |
| `--p-lavender` | `#C9BCE6` | `#B3A2E0` | Code, audio |
| `--p-amber` | `#EDCB8A` | `#E2BE72` | Archives, pinned star fill, the logo |
| `--p-rose` | `#EBC0C9` | `#DDA7B3` | Text |

**Group dots:** groups take pastels in the fixed `ORDER` below, cycling blue, peach, sage, lavender, amber, rose:

Images, PDF, Data, Developer, Text & writing, Media, Files, Design, Utilities, Finance, Business, Security, Social, Health, Student, Math, Productivity, Home & DIY, Kitchen, Travel, Device.

A group keeps its colour on every screen.

### 2.3 Contrast (measured, WCAG)

| Text | on paper | on card | on raised |
|---|---|---|---|
| ink, light | 12.9 | 14.1 | 11.8 |
| ink2, light | 6.8 | 7.4 | 6.2 |
| ink3, light | 4.8 | 5.3 | **4.4** |
| accent, light | 4.7 | 5.2 | **4.3** |
| bad, light | 4.8 | 5.3 | **4.4** |
| all dark tokens | 6.6 or more | 6.1 or more | 5.3 or more |

- The primary button measures 14.1 in light and 14.2 in dark. Ink on any pastel measures 8.1 or more. White on `--bad` measures 5.4.
- **Rule:** in light mode, `ink3`, `accent` and `bad` text never sits on `--raised` below 18px. Hover on a row with muted meta is fine, because the text is not read during the hover.
- **Text on a pastel is always `#2B2838`, in both themes.** Pastels stay light in dark mode.

### 2.4 Never

- Hue-to-hue gradients, gradient text, glows or coloured shadows.
- Purple-to-blue anything.
- Pastel page or card backgrounds.
- More than one accent in the chrome.

The marker highlight (`--hl`) is a flat shape, not a gradient.

---

## 3. Typography

- **Interface:** Inter (variable, optical size 14–32). The only weights are 400, 500 and 600. **Never use 700–900.**
- **Handwriting:** Caveat 600, once per screen at most. Use it for a short note next to the bright element, such as "nothing leaves this phone". Never use it in a heading, label or button.
- **Numbers:** add `font-variant-numeric: tabular-nums` to every figure, count and size. Use one format everywhere: `1,000`, `3.8 MB`, `−74%` (true minus sign).
- Use sentence case everywhere. No uppercase tracked labels, no italic for emphasis, and no full stops on headings, labels or buttons.
- Use negative letter-spacing only at 20px and above.

### 3.1 Desktop scale (Windows)

| Use | Size / line height | Weight | Tracking |
|---|---|---|---|
| Hero headline | 60 / 1.02 | 600 | −0.035em |
| Hero second line | 36 / 1.1 | 600 | −0.025em |
| Section title ("All tools") | 36 / 40 | 600 | −0.025em |
| Drop area title | 30 / 36 | 600 | −0.02em |
| Group title | 22 / 28 | 600 | −0.015em |
| Lede paragraph | 17 / 27 | 400, ink2 | 0 |
| Panel heading, wordmark | 15–16 / 20 | 600 | 0 |
| Body, buttons, rows | 14–15 / 20 | 400 / 500 | 0 |
| Counts, meta, captions | 12–13 / 16 | 400, ink3 | 0 |

### 3.2 Android scale

| Use | Size / line height | Weight |
|---|---|---|
| Result figure (−74%) | 44 / 48 | 600, −0.03em |
| Drop area title | 24 / 30 | 600 |
| App bar title, sheet/dialog title | 20 / 28 | 600 |
| Section heading | 17 / 24 | 600 |
| Body, list titles, buttons | 16 / 24 | 400 / 500 |
| Row subtitle, notes | 14 / 20 | 400, ink2 |
| Tab labels, small meta | 12–13 / 16 | 400–500 |

The minimum text size anywhere is 11px, and only for captions inside the drawn papers.

---

## 4. Space and layout

All spacing sits on a **4px grid**. Steps: 4, 8, 12, 16, 20, 24, 28, 32, 40, 48, 64, 72, 96.

Spacing inside a group is always smaller than spacing between groups.

### 4.1 Windows

| Element | Value |
|---|---|
| Title bar | Our own, 40 tall, `--paper`, no line under it. The toolbox mark (20) and "Toolbench" on the left in the hand font (21, `--ink2`); thin minimise, maximise/restore and close on the right, 46 wide each. Close turns Windows' red on hover. Both halves fade when another window is in front. Moving, double-click, the right-click menu, snap layouts and edge resizing work as in any window |
| Sidebar | 248 wide, or 60 with icons only (button at the left of the top bar, or Ctrl B; the choice is kept). `--side` background, hairline and a 14 radius where it meets the page. The icons stay in place while the names fade |
| Sidebar contents | Search button 36 → nav rows 34 (gap 2) → "Tools" label (24 above, 8 below) → group rows 34 with the group's icon on its pastel (24, radius 7), name and right-aligned count → footer. With icons only, every item's name appears beside it on hover or keyboard focus |
| Top bar | 52 tall. The hairline under it appears as the page scrolls beneath it. Contents in order: sidebar button, Back, breadcrumb, Ctrl K hint, spacer, "Needs internet" (online tools only), theme button, "Buy me a coffee" (`--p-peach`, `--on-pastel` text; the cup alone under 720 wide) |
| Scrolling | The page area scrolls, not the window, so the scrollbar sits below the title and top bars |
| Content | Side padding 32 (44 from 2200, 20 below 860). Pages are centred and stop growing where they still read well: Home and groups 1720, Library 1440, Settings 920, trackers and plain tools 960, other tool pages 1440 to 1840. Editors and viewers with something open use the whole width |
| Hero | Home opens with the title and its two actions, then a row with the drop area and the pinned tools as tiles, then a row with recent tools, recent files and pipelines, each a card. One column on narrow pages |
| Tool cells | 48 tall: icon, name, tag. A star at the end pins the tool: always there when pinned, otherwise under the mouse. The keyboard has the same star on the tool's page |
| Tool groups | 72 below the hero, 40 between groups. As many columns as fit at 250 each, three full rows shown (at least 12 tools), then "Show all N" |
| Lists | Groups and Library use as many columns as fit. Settings is one column: an icon, what the row does, its control at the right |
| Tool pages | The tool is the page. Other tools are one "Related" line at the bottom (six at most, and a link to the group). See 7.2 |
| Editors and viewers | Take the whole page and its height, with the picture, chart or code beside its controls |
| Breakpoints | By the page area's width (container queries), so the sidebar counts: ≤1060 hero stacks, ≤800 workspaces stack, ≤560 smaller headings. Window ≤1020: the sidebar keeps to icons, and its button lays the full one over the page |
| Smallest window | 480 × 420, so it also fits a 1080p screen at 200% scaling |

**From File Explorer.** Right-clicking a supported file shows **Toolbench**: up to eight common tools, then submenus of about 30 at most, then "Any file" and "Find a tool…". Dots after a name mean something is asked first or another window opens. A tool opens a small window (500 × 620, at least 380 × 320, Windows' own title bar) with one column: the tool's name and the file, then one thing at a time (progress, settings, or the result), and a bar at the bottom with at most three buttons, the main one last. Enter presses the main button and Escape closes, except while it works. The parts look the same as in the main window (`src/ui/pc.css`). While it works it shows the percentage large; when done, the drawn tick, the saved names and, for compressors, the figure with its bars. Before a run it shows only the settings the tool can't guess, with "More settings" for the rest.

Right-clicking a folder, the empty space inside one or a drive shows **Toolbench** with the six tools that work on a whole folder. They open in the main window.

### 4.2 Android

| Element | Value |
|---|---|
| App bar | 64 tall, sticky, `--paper`. The hairline appears only after scrolling. Contents: back (44) + title + up to 2 actions (44) |
| Content | Side padding 16, sections 28 apart |
| Bottom nav | 72 + safe area: Home, Browse, **Search** (centre, signature key), Library, Settings. Active item gets a 56×30 pill in `--raised` |
| Action bar | On tool screens it **replaces** the bottom nav. It holds a status note and buttons (48 tall), with padding 12/16/16 + safe area |
| Touch targets | 44×44 minimum, 48 for primary actions |
| Max width | 480, centred (tablets and Chromebooks) |

---

## 5. Shape and depth

| Element | Radius |
|---|---|
| Keycap, tag, small chip | 5–6 |
| Row hover, input, nav row | 8–10 |
| Search field, chip, segmented control | 10–12 |
| Card, panel, tile, grid | 14–16 |
| Signature elements | Uneven ("hand-cut") radii, see 5.1 |

**Nested radius:** an inner radius equals the outer radius minus the padding between them, and is never less than 4.

**Depth:** surfaces are separated by a tone step plus a hairline (`--line2`). There are no soft drop shadows on things at rest. The only shadows are:
- the signature offset shadow;
- the palette dialog, which may add `0 16px 48px rgba(0,0,0,.12)`.

### 5.1 The signature: ink outline with an offset paper shadow

```css
.ink {
  border: 2px solid var(--outline);
  border-radius: 12px 14px 11px 15px / 14px 11px 15px 12px;  /* hand-cut, never even */
  box-shadow: 3px 4px 0 var(--shadow);                         /* offset, no blur */
  transition: transform .12s var(--ease), box-shadow .12s var(--ease);
}
.ink:active { transform: translate(3px, 4px); box-shadow: 0 0 0 var(--shadow); }  /* presses flat */
```

| Size | Shadow | Radius |
|---|---|---|
| Small button / tab key | `2px 3px` | as above |
| Button | `3px 4px` | as above |
| Drop area, dialog | `5px 6px` | `22px 28px 20px 30px / 28px 20px 30px 22px` |

**Use the signature on:**
- primary and secondary buttons;
- the drop area;
- the Search tab key;
- the palette and confirm dialogs, and the bottom sheet's top edge;
- toasts;
- the drawn papers and PDF pages.

**Never use it on:** cards, list rows, chips, inputs, the sidebar or panels.

---

## 6. Icons

- Use **the set in `prototypes/shared/flow.js` (`ICON`)** only. It is drawn as 24×24 outlines with a 1.5 stroke and round caps and joins.
- Sizes:
  - **16** for desktop rows and buttons;
  - **20** for Android rows and buttons;
  - **22** for Android app bar and tab icons;
  - 14 for inline arrows.
- Icon colour is always `--ink3`, or `--ink` when the item is active.
- **No icons in tinted squares.** The pinned star is the only exception: its fill becomes `--p-amber`.
- A group uses its `CAT_ICON` icon and its pastel dot. The dot is 10–14, with a slightly irregular radius and a 1.5px ink ring.

### 6.1 Windows

Windows has its own set, drawn for the app in `src/design/pcIcons.ts`. Android keeps the set above, and none of the Windows set is in its bundle.

- 24×24, 1.75 stroke, round caps and joins, slightly uneven corners. A part can be filled with paper so a shape in front covers what is behind it, or with ink for small solid marks.
- **A tool's icon is a subject and an action**: a film strip with scissors trims, with a speaker it takes the sound out. The action sits at the lower right and is cut free of the subject by a gap in the colour of the tile.
- No two tools of a group share a drawing. `tests/pc-icons.test.ts` checks this for every tool.
- Sizes: 16 in the sidebar, 18 to 24 in rows, 26 to 36 on tiles and cards, 52 in the drawing on a start screen.
- **Tool and group icons sit on their group's pastel** as a rounded tile. The ink on it is `--on-pastel` in both themes. Navigation and action icons have no tile. Settings rows use a `--raised` tile.

---

## 7. Components

| Component | Spec |
|---|---|
| **Primary button** | `.ink.primary`: `--btn-bg` fill and border, `--btn-fg` text, 500 weight. Desktop height 44 (small: 36); Android 48 |
| **Secondary button** | `.ink`: `--card` fill, ink text, signature outline |
| **Danger button** | `.ink.danger`: `--bad` fill, white text. Used only inside a confirm dialog |
| **Disabled button** | `--raised` fill, `--ink3` text, `--line2` border, no shadow, `cursor:not-allowed`. Never use opacity alone |
| **Keycap** | 20 tall, 1px `--line2` border with a 2px bottom, radius 5, 11px/500. Shown beside the action, as in "Ctrl K" |
| **Search (desktop)** | Sidebar button (36) and top-bar hint, both open the palette. The Ctrl K and `/` shortcuts work anywhere |
| **Search (Android)** | 52 tall field on Home, which opens the Search screen. The Search screen has the input in the app bar, "Try" chips and Recent |
| **Palette** | Dialog 640 wide with a 56px input, 40px results (ink3 icon, name, group on the right). Keys: ↑ ↓ Enter Esc. Shows Pinned when empty, plus a "no match" hint |
| **List row** | Android: 56 minimum height, padding 8/16, gap 14, icon + title (16) + subtitle (14, ink2) + right-hand meta or chevron. Dividers are inset hairlines |
| **Tool cell (desktop)** | 44 tall, name + muted tag ("Needs internet", "Android only", "Windows only", "India"). Hover is a `--raised` tone step |
| **Tile (pinned)** | Card, radius 14, 84 tall, icon on top and name at the bottom (15/500). Two columns on Android |
| **Chip** | 40 tall, radius 10. When selected: ink fill with paper text |
| **Segmented control** | `--raised` track with padding 4. The selected segment is `--card` with a hairline ring. Use it for 2–3 options (format, theme, page size, Library tabs) |
| **Slider** | 6px track in `--line2`; 26px thumb with the signature outline. Ends labelled in words ("Smaller file", "Sharper photo") |
| **Card** | `--card`, 1px `--line2`, radius 16. The basic container |
| **Drop area** | Signature outline, radius `22 28 20 30 / 28 20 30 22`, dotted paper inside (1px `--line2` dots every 20px). Contents: title, one line, file-type tags, primary + secondary button, Caveat note, and three drawn papers (photo, PDF, spreadsheet). The papers **fan out** while a file is dragged over |
| **Bottom sheet** | Android "Open with": the outline on the top edge only, top radius 24–28, a 36×4 handle, max height 85vh, rising 40px in 280ms |
| **Confirm dialog** | Signature outline, title + one sentence that says what will be lost, then Cancel and the danger action. Focus lands on Cancel |
| **Toast** | Ink fill with paper text and the signature shape. Title + optional line. Sits above the action bar or bottom nav. Disappears after 3s; `role=status` |
| **Progress** | 6px bar in `--line2` with an ink fill (`scaleX`). Shows a figure, e.g. "Compressing 3 of 6" or "Page 2 of 6" |
| **Result (bright element)** | Big figure (−74%), one plain line, then before and after bars (peach and sage, 1.5px ink outline, scaled to size) with tabular sizes on the right |
| **Chain line** | "From [Image Compressor] → [6 photos]", tags with hairlines. Shows how chaining connects tools |
| **Group header (desktop)** | The group's icon on its pastel (36) + title (22) + count (ink3) + description (ink2) + "Show all N" (accent) |

### 7.1 Windows states

`src/ui/pc.css` holds these for both windows of the Windows app. The phone never loads it.

| Component | Hover | Pressed | Chosen or open |
|---|---|---|---|
| Signature button | Lifts 1px, shadow `4px 5px`, a tone step | Presses flat | |
| Quiet button, icon button, toolbar button, chip, row | `--raised` | `--line2` | Toolbar button and chip: ink fill |
| Field, dropdown, search | Border `--ink3` | | Accent ring; a dropdown's arrow turns over |
| Segmented control, sidebar | Ink text | | A card behind the name, which slides to the next choice |
| Tick box | Border ink | | Ink fill, hand-drawn tick |
| Switch (a setting that is on or off) | Border ink | | 42 × 24, ink fill, the knob moves across |
| Slider | Thumb `--raised` | Thumb ink | The track is `--ink2` up to the thumb |
| Figure that copies | `--raised` and a copy icon | `--hl` | |
| Drop area | The papers fan out; a click anywhere chooses files | | |

- Buttons repeated on every row of a list have a hairline and no signature.
- A row's hover is a rounded patch inside its card.
- Empty states show two drawn sheets with an icon over the text.
- An inline error has an icon and a 5% wash of `--bad`.
- A compressor's result leads with the figure and its before and after bars. Other tools show the file, its size and whether it is saved.
- In the palette, what was typed is marked with `--hl`, and tools have their icon on the group's pastel.

### 7.2 Windows tool pages

| Page | What it shows |
|---|---|
| **Start screen** (a tool that takes files, before it has one) | A large drop area: what goes in, the tool and what comes out, drawn; a title, one sentence, the button, the formats. Beside it the tool's options, or what it can do. Below it files opened before that it takes, or the steps |
| **Files added** | Photos as a grid of cards, other files as rows, with a place to add more. Options beside them |
| **Finished** | The result on the left as pictures or papers. On the right what was saved, and up to eight tools to continue with; the rest open on request |
| **Text tools** | Text, result and options as panes. Until there is text the result pane runs one of the tool's own examples, marked "For example" |
| **Generators** | The result large, the options beside it |
| **Instruments** (timers, sound, tuner, clock) | A dial card on the left as tall as the window allows, settings beside it. Sound tools draw the sound from their real numbers |
| **Folder, camera and switch tools** | A start screen with their own drawing. Nothing is offered to drop |
| **Saved documents** | Cards on the group's pastel, the first one makes a new document |

Nothing invented is shown as if it were real: examples are labelled, and recent files are the user's own.

---

## 8. States (every screen, every tool)

| State | Rule |
|---|---|
| **Loading** | Skeleton blocks in `--raised` (no shimmer), on Windows only after 250 ms so quick pages never flash. Text such as "Reading…" or "Working out the size…" |
| **Empty** | Dashed `--line2` box or the drop area: a bold line saying what is missing, and one line saying what to do ("Tools you open show up here") |
| **Error** | Shown inline, next to the cause: a `--bad` icon box, a message saying what happened and what is accepted, and a Remove or Try-another action. Never only a toast |
| **Disabled** | See the disabled button above. Settings are locked during work (50% opacity, `aria-disabled`) |
| **Working** | The action bar becomes progress + Cancel. Cancel always works |
| **Done** | The bright element (result), then Save, ZIP, and **Send to** the next tool |
| **Confirm** | Required before losing unsaved results, clearing Recent or resetting pins. Not needed for actions that can be undone |
| **Stale** | Changing a setting after a job finishes returns those files to "ready". The primary button appears again |

---

## 9. Motion

- **Easing:** one curve, `--ease: cubic-bezier(.22,1,.36,1)`.
- **Durations:**

| Use | Duration |
|---|---|
| Hover, colour change | 150ms |
| Press | 120ms |
| Dialog | 200–220ms |
| Screen enter (fade + 8px rise) | 260ms |
| Bottom sheet (40px rise) | 280ms |
| Papers fan-out | 350ms |
| Hero entrance stagger | 50ms steps, 3 items maximum |

- **Animate only** `transform`, `opacity`, `background-color`, `border-color` and `color`. Never animate layout properties or `transition: all`.
- **Windows** adds the rows below. The code is in `src/ui/pc.css`, `src/ui/desktop.css` and `src/ui/motion.ts`.

| Use | Duration |
|---|---|
| Dialog, palette, backdrop leaving (keeps its contents until it is gone) | 160ms |
| Dropdown opening and closing | 120ms |
| The card behind a choice sliding to the next | 220ms |
| Rows joining, leaving or moving in a list | 220–240ms |
| The tick of a finished job (its line is drawn) | 320 + 160ms |
| "After" bar shrinking from the "before" size | 500ms |
| Theme change (cross-fade) | 200ms |
| Home's three parts and the marker, once per start | 360ms in 50ms steps, marker 400ms |

  The drawn tick animates `stroke-dashoffset`; it is the one exception to the list above.
- **Forbidden:** looping motion, pulse, shimmer, bounce, parallax, and scale on hover.
- `prefers-reduced-motion: reduce` turns all animation and transitions off. On Windows that is Settings → Accessibility → Visual effects → Animation effects.

---

## 10. Copy

- **Plain and specific:**
  - "Compress 6 photos", not "Start".
  - "No tool opens .xyz files yet", not "Unsupported file".
- **No exclamation marks or hype words** ("seamless", "magic", "supercharge") and no greeting headlines.
- **Every claim can be checked:** "1,000 tools", "997 work without internet", "Nothing is uploaded". Don't add user counts or ratings.
- **Changes state their comparison:** "6 photos are 7.8 MB smaller", "10.5 MB → 3.0 MB (−71%)".
- **Short labels:** "Search", not "Search anything…".
- **Platform words:** Windows says "this PC"; Android says "this phone". Files go to "your Downloads folder".

---

## 11. Accessibility

- AA contrast, as in section 2.3. Focus ring: 2px `--accent` with a 2px offset on every control.
- Touch targets: 44 minimum, 48 for primary actions.
- Every icon-only button has an `aria-label`, e.g. "Send to Images to PDF", "Remove trip-notes.txt", "Pin Image Compressor".
- Toggles use `aria-pressed`. Segmented controls use `role=radiogroup` with `role=radio` and `aria-checked`.
- The palette is a combobox with a listbox and `aria-activedescendant`.
- Status changes (results, progress, toasts) are announced through `role=status`.
- The keyboard alone reaches everything. Dialogs trap focus, and Esc closes them.

---

## 12. Navigation model

**Windows**
- The sidebar holds Home, All tools, Recent, Pinned, Pipelines, then the 21 groups with counts. The group in view is highlighted while scrolling.
- Ctrl K / `/` opens the palette from anywhere. Empty, it shows recent tools, pins and the main actions; typed in, it finds tools, pages, actions, groups and saved documents.
- Ctrl B switches the sidebar between names and icons. Ctrl , opens Settings, Ctrl S saves the result, the arrow keys move a segmented control or chips and walk the "Open with" list, F11 is full screen, Ctrl + / − / 0 change the page size (kept), and F1 lists every shortcut.
- Dropping or pasting files on the window gives them to the open tool. When it doesn't take them, "Open with" lists every tool that does, grouped, with a search. A folder also lists the folder tools.

**Android**
- Bottom nav: Home, Browse (group → tools), Search, Library (Recent / Pinned / Pipelines), Settings.
- Tool screens hide the nav, add a back button, and use the action bar.
- **Share to Tool Kit**, or "Choose file", opens the "Open with" bottom sheet.

**Chaining (both platforms)**
- A finished tool lists only the tools that accept its output, under "Send to".
- The next tool shows the chain line.
- Pairs that are sent often are kept as Pipelines.

---

## 13. Theme

- **Default: Light.** On first launch the app always starts light, whatever the OS setting.
- In Settings → Appearance, the options are **Light** (default), **Dark** and **System**. The choice is saved locally: key `utk.sketch.themePref` on Android; `utk.sketch.theme` in the desktop prototype.
- Dark mode is warm charcoal (2026-12-14; was AtmosSketch's navy night paper). Pastels stay light, and text on them stays `#2B2838`.
- `theme-color` follows the theme: `#F6F4EC` for light, `#1B1A1D` for dark.

---

## 14. Do and don't

| Do | Don't |
|---|---|
| One bright element per screen | Colour spread across the frame |
| Pastels that mean a group, a file type or a result | Pastel backgrounds and tinted icon squares |
| The signature on pressable things | Outlines and offset shadows on every card |
| Inter at 600 maximum, sentence case | 800 headlines, uppercase tracked labels |
| Real counts and sizes, tabular figures | Invented stats, "Loved by…" |
| Inline errors with a fix | A toast as the only error |
| Two actions in a hero (one primary) | Three or more buttons side by side |

---

## 15. Tokens (copy into the app's `tokens.css`)

```css
:root {
  --paper: #f6f4ec;
  --side: #efece2;
  --card: #ffffff;
  --raised: #efebe0;
  --ink: #222126;
  --ink2: #535157;
  --ink3: #6b6870;
  --line: #ece7dc;
  --line2: #e2dccd;
  --outline: rgba(34, 33, 38, 0.88);
  --shadow: rgba(34, 33, 38, 0.14);
  --accent: #3d6189;
  --hl: #c8dcef;
  --ok: #2f6b3c;
  --ok-bg: #dcefdc;
  --bad: #b0412f;
  --p-lavender: #d9cff2;
  --p-sage: #c9dcbc;
  --p-blue: #c6dbef;
  --p-peach: #f0b9a8;
  --p-amber: #f4d58f;
  --p-rose: #f2c3d2;
  --p-mint: #bfe3d3;
  --p-periwinkle: #c8cdf4;
  --p-apricot: #f8c9a3;
  --p-slate: #cfd6de;
  --btn-bg: #222126;
  --btn-fg: #ffffff;
  --on-pastel: #222126; /* DESIGN.md §13: text on pastels stays dark in both themes */
  --ease: cubic-bezier(0.22, 1, 0.36, 1);
  --font: "Inter", system-ui, sans-serif;
  --hand: "Caveat", cursive;
  color-scheme: light;
}
/* Warm charcoal, the paper's night side: no blue or purple cast. */
:root[data-theme="dark"] {
  --paper: #1b1a1d;
  --side: #171619;
  --card: #242327;
  --raised: #2e2c31;
  --ink: #efece4;
  --ink2: #c4c0b8;
  --ink3: #a5a19a;
  --line: #2f2d32;
  --line2: #3a383d;
  --outline: rgba(239, 236, 228, 0.6);
  --shadow: rgba(0, 0, 0, 0.5);
  --accent: #a8c4e4;
  --hl: #34465c;
  --ok: #b6d9a8;
  --ok-bg: #26382a;
  --bad: #ec9a88;
  --p-lavender: #bfb2e6;
  --p-sage: #aac69a;
  --p-blue: #a6c4e2;
  --p-peach: #e5a08b;
  --p-amber: #e5c374;
  --p-rose: #e0a6b9;
  --p-mint: #9fcfba;
  --p-periwinkle: #a9b0e6;
  --p-apricot: #ebb285;
  --p-slate: #aab4bf;
  --btn-bg: #efece4;
  --btn-fg: #1b1a1d;
  color-scheme: dark;
}
```

**Fonts:** ship Inter (variable) and Caveat as local woff2 files in the app. The prototypes load them from Google Fonts, but the app must not, because it has to work offline. Both fonts are under the SIL Open Font License.

---

The unslop method is by Damir Sokolovsky (@heydamir), CC BY 4.0.
