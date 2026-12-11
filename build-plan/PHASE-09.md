# Phase 9 · Studios, trackers and device tools

**Goal:** the hand-built tools: editors, planners, boards, logs, maker studios, and the tools that use the phone's sensors. These are the tools people come back to every day, so their data must never be lost.

**Tools:** 60, listed in `tools/phase-09.json`:

| Kind | Tools |
|---|---|
| Trackers and logs (SQLite) | 22 |
| Productivity studios | Notes, To-Do, Kanban, Mind Map, Flowchart, Whiteboard, Gantt, Journal, Daily Planner, Checklist, Calendar Maker |
| Design maker studios | Logo, Business Card, Letterhead, Certificate, Invitation, Flyer, ID Card, SVG Path Editor |
| Developer studios | Markdown Editor, Mermaid Editor, HTML/CSS/JS Playground, CSS and JS Playgrounds, Flexbox Playground, Cubic Bezier Editor |
| Writing | Cover Letter Builder, Teleprompter |
| Kitchen and travel planners | Recipe Card, Nutrition Label, Travel Budget |
| Security | Password Vault |
| Device (Android) | Compass, Bubble Level, GPS Speedometer, Flashlight & SOS, Magnifier, Touchscreen Test, Sensor Viewer, Device & Battery Info, Dead Pixel Test, Click Speed Test, Refresh Rate Test |

**Depends on:** phases 2–6 (SQLite, images and PDF export) · **Size:** 8–10 sessions

## Prompt

```
Start (or continue) phase 9 of Ultimate Tool Kit. Read context/PROGRESS.md, build-plan/00-RULES.md, DESIGN.md, build-plan/PHASE-09.md and context/LOG.md, then open context/TOOLS.md at "Phase 9". Build the shared studio kit first if not done, then one studio or ~8 trackers/device tools per session. Data-loss tests are mandatory. Update context/LOG.md at the end.
```

## Step 0: the shared studio kit

- **Document model:** every studio saves to SQLite as versioned JSON documents, with autosave 1 s after the last edit and on `onPause`.
- **Undo/redo:** 100 steps, kept per document.
- **Library integration:** documents appear in Library → "Your files" (a new tab), with rename, duplicate, delete (confirm) and export.
- **Export:** PNG/SVG/PDF through the phase 5/6 engines; JSON for backup and import.
- **Canvas:** one canvas layer (pointer + pinch zoom + pan, snapping, selection handles that are 44px on touch). The board/diagram studios share it.
- **Backup:** Settings → "Back up all data" writes one encrypted file (AES-GCM, password from the user). "Restore" reads it. Test the round trip.

## Batch order

1. **Trackers:**
   - habit (pilot exists), workout, weight with chart, blood pressure, blood sugar, period (local, extra-private: optional app lock via the Android biometric prompt), medicine schedule (with local notifications: ask for the permission in context), budgets, subscriptions, cash book/ledger, stock and inventory, goals/OKR, content calendar.
   - Charts follow the `DESIGN.md` chart rules. Every tracker exports CSV.
2. **Notes and lists:** Notes (Markdown, local), To-Do, Checklist, Journal, Daily Planner, Time Blocker.
3. **Boards and diagrams:** Kanban, Mind Map, Flowchart, Whiteboard/Sketchpad, Gantt, Mermaid Editor (`mermaid` lazy-loaded in a Worker).
4. **Developer studios:**
   - Markdown Editor (CodeMirror 6, preview), HTML/CSS/JS Playground (sandboxed iframe, no network: CSP `default-src 'none'`), CSS and JS Playgrounds, Flexbox Playground, Cubic Bezier Editor.
5. **Maker studios:**
   - Logo, Business Card, Letterhead, Certificate, Invitation, Flyer/Poster, ID Card, Recipe Card, Nutrition Label, Calendar Maker, Cover Letter.
   - One layout engine with templates, bundled fonts (≤ 25 families, subset Latin + Devanagari), and print-accurate PDF export (bleed and crop options).
6. **Password Vault:**
   - Argon2id key, XChaCha20-Poly1305 or AES-GCM; the key never touches the webview unencrypted longer than needed.
   - Auto-lock and clipboard auto-clear after 30 s.
   - **Security review before ticking:** threat model in context/LOG.md.
7. **Device tools (Kotlin plugin):**
   - Compass (rotation vector), Bubble Level (gravity), GPS Speedometer (fused location, asked in context, works offline), Flashlight & SOS (`CameraManager.setTorchMode`), Magnifier (CameraX preview + zoom + torch), Touchscreen Test, Sensor Viewer, Device & Battery Info, Dead Pixel Test, Click Speed Test, Refresh Rate Test.
   - Every permission is asked only when its tool opens, with one plain line explaining why. If the user denies it, the tool shows the state and an "Open settings" button.

## Tests

- **Data loss:** kill the app (`adb shell am kill`) 0.5 s after an edit, then reopen: the edit is there. Run it for every studio and tracker.
- **Migration:** a schema change test opens a v1 document with v2 code.
- **Backup:** round trip with 1,000 tracker entries and 50 documents.
- **Sensors:** a mocked sensor feed in tests. On the real phone, compass within ±5° of a reference app, level within ±0.5°.

## Gate (adds to 00-RULES §7)

- [ ] All 60 are ticked.
- [ ] Zero data loss in the kill test for every studio and tracker.
- [ ] Password Vault threat model reviewed by the user.
