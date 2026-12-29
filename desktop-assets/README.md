# Microsoft Store images

Made from the real Windows app: `raw/` and `screenshots-plain/` are captures of its own windows with real files in them, and the results (sizes, charts, loan figures) are what the tools gave. The frames, captions, colours and fonts follow the Google Play images. `MICROSOFT-STORE-DETAILS.txt` has the text for every Partner Center field and says which image goes where.

To make the same set for another app, give that project `STORE-ASSETS-PLAYBOOK.md`: the method, the skills and general versions of these scripts in one file.

| Partner Center field | Files | Size |
| --- | --- | --- |
| Desktop screenshots (up to 10) | `screenshots/01-home.png` … `10-dark.png` | 3840x2160 |
| The same screens with nothing added | `screenshots-plain/01-home.png` … `09-dark.png` | 3840x2160 |
| 1:1 App tile icon | `store-logos/app-tile-icon-300x300.png` | 300x300 |
| 1:1 Box art | `store-logos/box-art-2160x2160.png`, `box-art-1080x1080.png` | |
| 2:3 Poster art | `store-logos/poster-1440x2160.png`, `poster-720x1080.png` | |
| 16:9 Super hero art | `hero/super-hero-3840x2160.png`, `super-hero-1920x1080.png` | |
| Not for Partner Center: website and social posts | `hero/feature-graphic-1920x1080.png` | 1920x1080 |
| Not for Partner Center: the MSIX package's `Assets` folder | `package-icons/` | 72 files |

Microsoft's rules used here (Microsoft Learn, checked 2026-12-24): PNG up to 50 MB, screenshots 1366x768 or larger, Super hero art without text or app screens, nothing important in the bottom third.

The captions state shipped facts only: no "best", "#1", price or competitor name. The app mark is not repeated on the screenshots, because Microsoft asks for no extra logos there.

## Re-run

From `desktop-assets/`:

```sh
node src/make.mjs        # all images, or only those whose path contains a word: node src/make.mjs hero 03-pdf
python src/finish.py     # RGB, sizes checked, package icons, contact-sheet.png
```

To take the app's screens again, build a copy with its own identifier first. The normal build would open your own Toolbench data and add to its recent tools; `capture.mjs` stops if it sees that.

```sh
echo {"identifier":"com.ultimatetoolkit.shots"} > shots.json
pnpm tauri build --debug --no-bundle --config shots.json
node src/capture.mjs D:/dev/cargo-target/debug/toolkit.exe "D:/dev/toolbench-store-samples/Coast trip"     # add names to take only some
```

The sample files (`D:\dev\toolbench-store-samples\Coast trip`) are made up. The photos in them are Unsplash photos from picsum.photos.
