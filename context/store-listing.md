# Google Play store listing: draft for the user to submit

Status: draft. Nothing is uploaded. Every number below is checked against `src/core/catalog.json` (Android: 991 tools, 986 work without internet).

## App name (30 characters max)

**Toolbench: All-in-One Tools** (27 characters). Locked by the user on 2026-12-15.

- The brand is "Toolbench"; the label under the launcher icon is `Toolbench`.
- "All-in-One Tools" is the phrase searchers type. On Play (US, 2026-12-15) every top result for "all in one tools" carries it word for word, and the rivals claim 45 to 280 tools.
- No tool count in the title: "1000" is false on Android (991 tools), and "990" would push "All-in-One" past the 30-character limit. The count goes in the short description, the feature graphic and the first screenshot.

## Short description (80 characters max)

> 990+ offline tools: PDF, video, photo, converters, calculators. Nothing uploaded.

(80 characters. It carries the count and the high-volume words the title leaves out. "990+" is true: 991 Android tools, 986 offline.)

## Full description (4,000 characters max)

> Tool Kit puts 991 everyday tools in one app. Compress photos, merge PDFs, convert units, format JSON, split bills, track habits, cut audio and much more. All of it runs on this phone.
>
> **Your files stay on this phone**
> Tools work on the phone itself. Your files are never uploaded and there is no account. A small banner ad at the bottom keeps the app free. 986 of the 991 tools work in airplane mode.
>
> **Find a tool fast**
> Search by name or by what you want to do, such as "make pdf smaller" or "jpg to png". Pin the tools you use most. Share a file to Tool Kit, or use "Open with", and it suggests the tools that take it.
>
> **Chain tools together**
> Send one tool's result straight into the next: resize photos, turn them into a PDF, then compress the PDF. A chain you use twice can be saved and run again.
>
> **What's inside**
> • Images (128): compress to a target size, convert HEIC, AVIF and WebP, crop, resize, remove the background by colour, passport photos, collages, watermarks, EXIF.
> • PDF (83): merge, split, compress, rotate, sign, fill forms, add page numbers, PDF to images and text, password protect.
> • Developer (151): JSON, YAML, CSV and XML formatters and converters, regex tester, JWT decoder, hashes, UUIDs, cron, playgrounds.
> • Text & writing (72): word counter, case converter, readability, Markdown editor, teleprompter, transliteration.
> • Media (65): trim and convert video and audio, video to MP3, GIFs, subtitles (SRT and VTT), ringtone maker.
> • Data (58): view Excel, CSV, Parquet and SQLite files, query a CSV with SQL, pivot tables, charts.
> • Finance (55): EMI, SIP, FD, income tax (India, old and new regime), loan comparison, budget tracker.
> • Also: design and print makers (business cards, certificates, calendars), student tools, math solvers, health calculators and logs, home and DIY, kitchen, travel, a compass, a bubble level, a GPS speedometer, device tests, and an encrypted password vault.
>
> **Needs internet (5 tools, only when you use them):** currency rates, DNS lookup, password breach check (only the first 5 characters of a hash are sent), HTTP client and WebSocket client. Wi-Fi File Transfer works over your own Wi-Fi.

Before submitting:
- Check the full description is under 4,000 characters (it is about 2,000).
- Check that every number still matches the catalog. If a tool's group changes, re-run the count:

```sh
python -c "import json;c=json.load(open('src/core/catalog.json'))['tools'];..."
```

## Screenshots (8, phone, from the real app)

These are taken on your phone, not made up:

1. Home
2. Open with (a shared photo, with the tools that take it)
3. Browse (categories)
4. Search ("compress")
5. Image Compressor, done (sizes before and after)
6. Images to PDF
7. Library
8. Home, dark theme

## Feature graphic

1024 × 500 PNG in the Sketchbook look: paper background, the app mark, and "991 tools · nothing uploaded". To be made from the app's own tokens; not made yet.

## Data safety form

The app's own code collects nothing. The banner ad (Google AdMob, added 2026-12-16) does, so the form declares what Google's SDK collects and shares, following Google's AdMob Data safety guidance:
- **Contains ads:** yes (Play Console, App content → Ads).
- **Advertising ID:** used, for advertising (App content → Advertising ID).
- **Collected and shared, by the Google Mobile Ads SDK, for advertising or marketing, analytics, and fraud prevention, security and compliance:**
  - Location: approximate location (from the IP address).
  - App activity: app interactions (ad taps and views).
  - App info and performance: crash logs and diagnostics.
  - Device or other IDs: the advertising ID.
- **Optional or required:** required, except where the consent form (EEA, UK, Switzerland) lets the user refuse personalised ads.
- **Files, text typed into tools and tool results:** not collected and not shared.
- **Explanation for online tools:**
  - The 5 online tools send only what you type into them, to the service you're asking: the currency rates provider, a DNS-over-HTTPS resolver, the Have I Been Pwned range API, or the server you enter.
  - The app itself receives none of it.
- **Encryption in transit:** yes (HTTPS) for the built-in services.
- **Deletion:** all data is on the phone. Clearing the app's storage or uninstalling deletes it.

## Content rating

Utility; no user-generated content shared with others, contains ads (banner, capped at PG content), no purchases. Expected rating: Everyone / PEGI 3.

## Rollout (PHASE-10 step 11)

1. Internal testing track.
2. Closed testing: 12 or more testers for 14 days, if the developer account needs it.
3. Production at 10%.
4. Production at 100%.

Crashes and ANRs are watched in Play Console vitals only.
