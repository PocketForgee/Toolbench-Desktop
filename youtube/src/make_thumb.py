"""Downscales src/thumbnail-2x.png (LANCZOS) to 1280x720 and 1920x1080, PNG and JPG, each under 2 MB; also a 320 px preview."""
import os
from PIL import Image

src = Image.open("src/thumbnail-2x.png").convert("RGB")
for w, h in ((1280, 720), (1920, 1080)):
    im = src.resize((w, h), Image.LANCZOS)
    im.save(f"thumbnail-{w}x{h}.png", optimize=True)
    im.save(f"thumbnail-{w}x{h}.jpg", quality=90, optimize=True)
    for ext in ("png", "jpg"):
        mb = os.path.getsize(f"thumbnail-{w}x{h}.{ext}") / 1e6
        assert mb < 2, (w, ext, mb)
        print(f"thumbnail-{w}x{h}.{ext} {mb:.2f} MB")
src.resize((320, 180), Image.LANCZOS).save("src/preview-320.png")
