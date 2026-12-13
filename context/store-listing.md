# Google Play store listing: draft for the user to submit

Status: draft. Nothing is uploaded. Every number below is checked against `src/core/catalog.json` (Android: 991 tools, 986 work without internet).

## App name (30 characters max)

**Tool Kit: 990 offline tools** (27 characters)

- The plan's "Tool Kit: 1,000 offline tools" isn't true on Android: 9 of the 1,000 are Windows-only, and 5 of the 991 Android tools need internet.
- Alternative, if "offline" should be exact: **Tool Kit: 991 everyday tools** (28 characters).

## Short description (80 characters max)

> 991 tools for files, photos, PDFs and more. 986 work offline. No sign-up, no ads.

(80 characters. "No ads" stays only if the release has no ads, which it doesn't.)

## Full description (4,000 characters max)

> Tool Kit puts 991 everyday tools in one app. Compress photos, merge PDFs, convert units, format JSON, split bills, track habits, cut audio and much more. All of it runs on this phone.
>
> **Your files stay on this phone**
> Tools work on the phone itself. Nothing is uploaded, there is no account, and there are no ads, analytics or trackers. 986 of the 991 tools work in airplane mode.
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

- **Data collected:** none.
- **Data shared:** none.
- **Explanation for online tools:**
  - The 5 online tools send only what you type into them, to the service you're asking: the currency rates provider, a DNS-over-HTTPS resolver, the Have I Been Pwned range API, or the server you enter.
  - The app itself receives none of it.
- **Encryption in transit:** yes (HTTPS) for the built-in services.
- **Deletion:** all data is on the phone. Clearing the app's storage or uninstalling deletes it.

## Content rating

Utility; no user-generated content shared with others, no ads, no purchases. Expected rating: Everyone / PEGI 3.

## Rollout (PHASE-10 step 11)

1. Internal testing track.
2. Closed testing: 12 or more testers for 14 days, if the developer account needs it.
3. Production at 10%.
4. Production at 100%.

Crashes and ANRs are watched in Play Console vitals only.
