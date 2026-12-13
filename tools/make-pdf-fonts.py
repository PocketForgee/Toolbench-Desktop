"""Static Inter instances for PDF text (crates/engine/assets/inter-{400,600}.woff2).

Made from the full Inter release (OFL; https://github.com/rsms/inter/releases, v4.1, InterVariable.ttf), so PDFs
can carry Latin, Greek, Cyrillic, Vietnamese and the common maths signs. PDF viewers draw only a font's default
outlines, so each weight is its own static font (opsz 14). The engine draws one glyph per character, so layout
tables are dropped. Run: python tools/make-pdf-fonts.py [path/to/InterVariable.ttf] (fontTools, a dev tool only;
default path D:/dev/fonts/inter/InterVariable.ttf)."""
import sys
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools import subset

root = Path(__file__).resolve().parent.parent
src = Path(sys.argv[1] if len(sys.argv) > 1 else "D:/dev/fonts/inter/InterVariable.ttf")
out = root / "crates" / "engine" / "assets"
RANGES = [
    (0x0020, 0x024F),  # Latin, Latin-1, Latin Extended-A and -B
    (0x02B0, 0x036F),  # spacing modifiers, combining marks
    (0x0370, 0x03FF),  # Greek
    (0x0400, 0x052F),  # Cyrillic and supplement
    (0x1E00, 0x1EFF),  # Latin Extended Additional (Vietnamese)
    (0x2000, 0x206F),  # punctuation
    (0x2070, 0x209F),  # superscripts and subscripts
    (0x20A0, 0x20CF),  # currency, incl. the rupee
    (0x2100, 0x218F),  # letterlike, number forms
    (0x2190, 0x21FF),  # arrows
    (0x2200, 0x22FF),  # maths operators
    (0x2300, 0x23FF),  # technical
    (0x25A0, 0x25FF),  # shapes
    (0xFB00, 0xFB06),  # ligature letters
    (0xFEFF, 0xFEFF),
    (0xFFFD, 0xFFFD),
]
unicodes = [u for a, b in RANGES for u in range(a, b + 1)]
for w in (400, 600):
    f = TTFont(src)
    inst = instantiateVariableFont(f, {"wght": w, "opsz": 14}, updateFontNames=False)
    opts = subset.Options()
    opts.layout_features = []
    opts.drop_tables += ["GSUB", "GPOS", "GDEF", "STAT", "meta", "DSIG"]
    opts.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]
    opts.notdef_outline = True
    opts.flavor = "woff2"
    s = subset.Subsetter(opts)
    s.populate(unicodes=unicodes)
    s.subset(inst)
    subset.save_font(inst, str(out / f"inter-{w}.woff2"), opts)
for p in sorted(out.glob("inter-*.woff2")):
    f = TTFont(p)
    cm = f.getBestCmap()
    print(p.name, p.stat().st_size, "glyphs", len(f.getGlyphOrder()), "rupee", 0x20B9 in cm, "alpha", 0x3B1 in cm, "zhe", 0x416 in cm, "fvar" in f)
