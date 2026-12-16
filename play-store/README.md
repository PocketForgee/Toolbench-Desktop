# Google Play images

Made from the real Toolbench screens: screenshots of the production web build (`raw/`, taken by `launch-video/tools/shots.mjs`), framed with a caption. Nothing is mocked up. Calculator results are real outputs of the app.

| Play Console field | Files | Size |
| --- | --- | --- |
| Phone screenshots | `phone-screenshots/01-home.png` … `08-dark.png` | 1080x1920, PNG 24-bit |
| 7-inch tablet screenshots | `tablet-7in/01-home.png` … `08-dark.png` | 1920x1080 |
| 10-inch tablet screenshots | `tablet-10in/01-home.png` … `08-dark.png` | 2560x1440 |
| Feature graphic | `feature-graphic-1024x500.png` | 1024x500 |
| App icon | `icon-512.png` (from `design/logo/toolbench-icon-512.png`) | 512x512, 32-bit |

The captions, in order:
1. "1,001 tools. One app."
2. "21 groups for every job"
3. "Find any tool fast"
4. "Smaller photos, same look"
5. "Every PDF tool you need"
6. "Loans, worked out"
7. "Classes left to 75%"
8. "Day or night"

They only state shipped facts. There is no "best", "#1", price or competitor name.

The tablet images show the phone layout, framed for a wide screen.

## Re-run

From `play-store/`:

```sh
node src/make_shots.mjs   # Edge through playwright-core renders src/shot.html and src/feature.html
python src/finish.py      # RGB, no alpha, optimised; asserts each size and the 8 MB limit
```

To refresh `raw/`, build and serve the web app (`vite build --outDir D:/dev/tb-dist`, `vite preview --outDir D:/dev/tb-dist --port 5199`). Then run `node tools/shots.mjs` in `launch-video/`, and copy the screens listed in `src/make_shots.mjs` here.
