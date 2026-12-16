"""Makes the Play images upload-ready: 24-bit RGB PNG (no alpha), optimised, and checks each size and the 8 MB limit.
Also writes icon-512.png (32-bit, from design/logo). Run from play-store/ after node src/make_shots.mjs."""
import glob
import os
from PIL import Image

WANT = {"phone-screenshots": (1080, 1920), "tablet-7in": (1920, 1080), "tablet-10in": (2560, 1440)}
for d, size in WANT.items():
    files = sorted(glob.glob(f"{d}/*.png"))
    assert 2 <= len(files) <= 8, (d, len(files))
    for f in files:
        im = Image.open(f).convert("RGB")
        assert im.size == size, (f, im.size)
        im.save(f, optimize=True)
        mb = os.path.getsize(f) / 1e6
        assert mb < 8, (f, mb)
        print(f"{f} {im.size[0]}x{im.size[1]} {mb:.2f} MB")
fg = Image.open("feature-graphic-1024x500.png").convert("RGB")
assert fg.size == (1024, 500)
fg.save("feature-graphic-1024x500.png", optimize=True)
icon = Image.open("../design/logo/toolbench-icon-512.png").convert("RGBA")
assert icon.size == (512, 512)
icon.save("icon-512.png", optimize=True)
print("feature graphic and icon ok")
