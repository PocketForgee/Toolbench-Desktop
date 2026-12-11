# Phase 10 · Hardening and Play release

**Goal:** prove that all 991 Android tools work together, quickly, offline and accessibly on real phones. Then ship a signed release to Google Play.

**Tools:** 0 new. All 991 are re-verified · **Depends on:** phases 1–9 gates passed · **Size:** 4–6 sessions plus store review time

## Prompt

```
Start phase 10 of Ultimate Tool Kit. Read context/PROGRESS.md, build-plan/00-RULES.md, DESIGN.md, build-plan/PHASE-10.md and context/LOG.md. Run the full regression first and report the numbers to me before fixing anything. Then work through the steps in order. Nothing is uploaded to the Play Console without my explicit go-ahead.
```

## Steps

1. **Full regression:**
   - All tool examples, fuzz runs and engine tests.
   - E2E: one scripted pass **per template** on the emulator, plus **one tool per group** on the real phone.
   - Report pass/fail per phase. Fix P0/P1 before anything else.
2. **Completeness:**
   - Zero "not built yet" screens (registry test).
   - All 991 ticked in `context/TOOLS.md`.
   - Every tool has `about`, `keywords` and examples.
   - Search finds every tool by name and keyword.
   - Every Send to pair works (automated over the `io` graph).
3. **Device matrix:**
   - Emulators API 26, 28, 31, 34, 35/36; small (360×640) and large (tablet) screens; font scale 1.3 and 2.0; dark theme; RTL (pseudo-locale).
   - Real devices: one low-end (2–3 GB RAM), one mid, one recent.
4. **Performance:**
   - Cold start under 1 s on the mid phone, under 1.5 s on the low-end phone.
   - Startup JS ≤ 200 KB gzip, and no tool chunk over budget.
   - Baseline Profiles for the Kotlin side if they help. Check for jank with `adb shell dumpsys gfxinfo`.
5. **Size:**
   - Final AAB per-ABI download ≤ 32 MB, measured with `bundletool get-size total`.
   - List the largest 10 contributors in context/LOG.md.
6. **Offline and network decision (ask the user):**
   - The 3 online tools (currency rates, DNS lookup, password breach check) and Wi-Fi transfer (LAN) need network permissions.
   - **Options:**
     1. Ship with INTERNET permission, used only by those tools, with a visible "Needs internet" label and no other network code (verified by a test that blocks network in every other tool).
     2. Ship without INTERNET permission and hide the 3 online tools on Android until a later update.
   - Record the user's choice.
   - Then verify with the phone in airplane mode: 988+ tools fully work.
7. **Accessibility:**
   - TalkBack pass on every shell screen and one tool per template.
   - Switch Access on the primary flow.
   - Contrast audit of every state in light and dark.
   - All touch targets 44px or more (automated scan over the CDP DOM).
8. **Privacy and security:**
   - No analytics and no crash SDK.
   - Dependency licence audit (`cargo deny`, `license-checker`) with LGPL/GPL notes. Third-party notices are shown in Settings → About → Licences.
   - `cargo audit` and `pnpm audit` are clean.
   - Privacy policy page in the AtmosSketch style (`C:\Users\yashd\Music\ATOMS\AtmosSketch\privacy\index.html` is the model): nothing collected, everything local.
9. **Release build:**
   - Upload keystore created by the user. It is never committed; paths come from `keystore.properties`.
   - Play App Signing. `versionCode` 1, `versionName` 1.0.0.
   - R8 on, and native debug symbols uploaded.
10. **Store listing** (draft only, for the user to submit):
    - Title "Tool Kit: 1,000 offline tools" (check the length limits).
    - Short and full description in the `DESIGN.md` copy voice: no claims we can't prove.
    - 8 phone screenshots from the real app (Home, Open with, Browse, Search, Compressor done, Images to PDF, Library, dark Home).
    - Feature graphic; Data safety form (no data collected or shared); content rating.
11. **Rollout plan:** internal testing track → closed testing (12+ testers for 14 days, if the account needs it) → production at 10% → 100%. Crashes and ANRs are monitored in Play Console vitals only.

## Gate (adds to 00-RULES §7)

- [ ] Regression is 100% green on the final build.
- [ ] The device matrix pass is recorded in context/LOG.md with any device-specific fixes.
- [ ] Size, start time and memory numbers meet budget, reported side by side with the phase 1 numbers.
- [ ] Network decision recorded, and the airplane-mode test passes.
- [ ] Signed AAB built, and the store listing draft is ready.
- [ ] **The user uploads, or explicitly approves an upload.** Claude never publishes to the Play Store alone.

## After phase 10

Start the **Windows plan**, which reuses the same codebase. The desktop shell follows `prototypes/06-sketchbook` (sidebar, top bar, Ctrl K palette, drop anywhere). Remaining work for it:

- the 9 tools in `tools/desktop-later.json`;
- an NSIS installer, the updater, tray, global hotkey and file associations.
