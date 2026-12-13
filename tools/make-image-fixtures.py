"""Writes the golden image fixtures in fixtures/images/ (phase 5 tests). Run: python tools/make-image-fixtures.py
Each picture is small and made from code, so the set can be rebuilt and checked into git."""
from pathlib import Path
from PIL import Image, ImageDraw

out = Path(__file__).resolve().parent.parent / "fixtures" / "images"
out.mkdir(parents=True, exist_ok=True)


def scene(w=96, h=64):
    """A picture that shows orientation: red top-left block, blue bottom-right, a gradient between."""
    im = Image.new("RGB", (w, h))
    px = im.load()
    for y in range(h):
        for x in range(w):
            px[x, y] = (int(255 * x / w), int(255 * y / h), 128)
    d = ImageDraw.Draw(im)
    d.rectangle([0, 0, w // 4, h // 4], fill=(230, 20, 20))
    d.rectangle([w - w // 4, h - h // 4, w - 1, h - 1], fill=(20, 20, 230))
    return im


Image.new("RGB", (1, 1), (10, 200, 30)).save(out / "1x1.png")
Image.new("RGB", (16384, 8), (90, 90, 90)).save(out / "strip-16384x8.png", optimize=True)
scene().convert("CMYK").save(out / "cmyk.jpg", quality=95)
scene().save(out / "progressive.jpg", quality=95, progressive=True)
g16 = Image.new("I;16", (64, 32))
g16.putdata([(x * 1024) & 0xFFFF for y in range(32) for x in range(64)])
g16.save(out / "gray16.png")
a = scene().convert("RGBA")
a.putalpha(Image.linear_gradient("L").resize(a.size))
a.save(out / "alpha.png")
frames = [Image.new("RGB", (40, 30), c) for c in [(255, 0, 0), (0, 255, 0), (0, 0, 255)]]
frames[0].save(out / "animated.gif", save_all=True, append_images=frames[1:], duration=100, loop=0)

# EXIF orientation 1-8: stored rotated/flipped so that, once the tag is applied, each shows scene() upright.
undo = {
    1: None,
    2: Image.Transpose.FLIP_LEFT_RIGHT,
    3: Image.Transpose.ROTATE_180,
    4: Image.Transpose.FLIP_TOP_BOTTOM,
    5: Image.Transpose.TRANSPOSE,
    6: Image.Transpose.ROTATE_90,
    7: Image.Transpose.TRANSVERSE,
    8: Image.Transpose.ROTATE_270,
}
for o, t in undo.items():
    im = scene() if t is None else scene().transpose(t)
    exif = Image.Exif()
    exif[0x0112] = o
    im.save(out / f"orient-{o}.jpg", quality=95, exif=exif)

good = (out / "progressive.jpg").read_bytes()
# Cut short: decoders show what arrived (a half-downloaded photo still opens), so this one must open.
(out / "truncated.jpg").write_bytes(good[: len(good) // 3])
# Broken: a JPEG start marker, then noise. This one must fail with a message.
(out / "corrupt.jpg").write_bytes(good[:2] + bytes((i * 37 + 11) % 256 for i in range(600)))
(out / "empty.jpg").write_bytes(b"")
(out / "text-renamed.jpg").write_text("This is a text file, not a picture.\n")
# The engine does not decode HEIC (Android's ImageDecoder does); it must refuse it cleanly.
(out / "sample.heic").write_bytes(b"\x00\x00\x00\x18ftypheic\x00\x00\x00\x00mif1heic" + bytes(200))
print("wrote", len(list(out.iterdir())), "fixtures to", out)
