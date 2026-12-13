"""Static Inter instances for PDF text (crates/engine/assets/inter-{400,600}.woff2), from the app's variable
Inter subsets (latin + latin-ext merged, opsz 14). PDF viewers draw only a font's default outlines, so each
weight needs its own static font. Run: python tools/make-pdf-fonts.py (needs fontTools, a dev tool only)."""
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.merge import Merger

root = Path(__file__).resolve().parent.parent
src = root / "src" / "design" / "fonts"
out = root / "crates" / "engine" / "assets"
out.mkdir(parents=True, exist_ok=True)
tmp = out / "_tmp"
tmp.mkdir(exist_ok=True)
for w in (400, 600):
    parts = []
    for sub in ("latin", "latin-ext"):
        f = TTFont(src / f"inter-{sub}-opsz-normal.woff2")
        f.flavor = None
        inst = instantiateVariableFont(f, {"wght": w, "opsz": 14}, updateFontNames=False)
        p = tmp / f"{sub}-{w}.ttf"
        inst.save(p)
        parts.append(str(p))
    merged = Merger().merge(parts)
    merged.flavor = "woff2"
    merged.save(out / f"inter-{w}.woff2")
for p in tmp.iterdir():
    p.unlink()
tmp.rmdir()
for p in sorted(out.glob("inter-*.woff2")):
    f = TTFont(p)
    print(p.name, p.stat().st_size, "glyphs", len(f.getGlyphOrder()), "rupee", 0x20B9 in f.getBestCmap(), "fvar" in f)
