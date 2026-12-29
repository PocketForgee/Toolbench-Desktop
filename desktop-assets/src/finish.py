"""Makes the Store images upload-ready: RGB without alpha, compressed, every size checked. Also makes the package icons
and the contact sheet. Run from desktop-assets/ after node src/make.mjs."""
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
    assert all(glob.glob(g) for g in WANT), "an image is missing"
    assert 4 <= len(glob.glob("screenshots/*.png")) <= 10, "Partner Center takes up to 10 desktop screenshots"
    with ProcessPoolExecutor(4) as pool:
        print(*pool.map(finish, jobs), sep="\n")
    print(package_icons(), "package icons")
    contact_sheet([f for f, _ in jobs if "plain" not in f and "1080x1080" not in f and "720x" not in f and "super-hero-19" not in f], "contact-sheet.png")
