"""Writes the PDF test files in fixtures/pdf/ (PHASE-06 "Tests"). Run: python tools/make-pdf-fixtures.py

Needs PyMuPDF and pypdf (dev tools only; nothing here ships). The files are small on purpose: the 500-page one
is text only. Passwords: user "user", owner "owner".
"""

import io
import os

import fitz  # PyMuPDF
import pypdf

OUT = os.path.join(os.path.dirname(__file__), "..", "fixtures", "pdf")
os.makedirs(OUT, exist_ok=True)
A4 = fitz.paper_rect("a4")


def path(name):
    return os.path.join(OUT, name)


def text_doc(n, size=A4, label="Page"):
    d = fitz.open()
    for k in range(1, n + 1):
        p = d.new_page(width=size.width, height=size.height)
        p.insert_text((72, 100), f"{label} {k}", fontsize=24)
        p.insert_text((72, 140), "The quick brown fox jumps over the lazy dog.", fontsize=11)
    return d


def save(d, name, **kw):
    d.save(path(name), garbage=3, deflate=True, **kw)
    d.close()


save(text_doc(1), "one-page.pdf")
save(text_doc(500), "500-pages.pdf")

# Scanned: the page is only a picture of text.
src = text_doc(1)
pix = src[0].get_pixmap(dpi=100)
d = fitz.open()
p = d.new_page(width=A4.width, height=A4.height)
p.insert_image(p.rect, stream=pix.tobytes("jpeg", jpg_quality=70))
save(d, "scanned.pdf")


def encrypted(name, algorithm, user="user", owner="owner", permissions=None):
    w = pypdf.PdfWriter(clone_from=path("one-page.pdf"))
    kw = {"user_password": user, "owner_password": owner, "algorithm": algorithm}
    if permissions is not None:
        kw["permissions_flag"] = permissions
    w.encrypt(**kw)
    with open(path(name), "wb") as f:
        w.write(f)


encrypted("encrypted-rc4.pdf", "RC4-128")
encrypted("encrypted-aes256.pdf", "AES-256")
# Opens without a password; printing and copying are switched off.
encrypted("restricted.pdf", "AES-128", user="", permissions=pypdf.constants.UserAccessPermissions(0))

# A form: a text box, a tick box and a choice.
d = text_doc(1, label="Form")
p = d[0]
for kind, name, rect, value in [
    (fitz.PDF_WIDGET_TYPE_TEXT, "full_name", fitz.Rect(72, 200, 300, 222), "Asha Rao"),
    (fitz.PDF_WIDGET_TYPE_CHECKBOX, "agree", fitz.Rect(72, 240, 90, 258), True),
    (fitz.PDF_WIDGET_TYPE_COMBOBOX, "city", fitz.Rect(72, 280, 220, 300), "Pune"),
]:
    w = fitz.Widget()
    w.field_type, w.field_name, w.rect = kind, name, rect
    if kind == fitz.PDF_WIDGET_TYPE_COMBOBOX:
        w.choice_values = ["Pune", "Delhi", "Chennai"]
    w.field_value = value
    p.add_widget(w)
save(d, "forms.pdf")

# Annotations: a highlight, a sticky note, a link.
d = text_doc(2, label="Notes")
p = d[0]
hits = p.search_for("quick brown fox")
p.add_highlight_annot(hits[0])
p.add_text_annot((400, 100), "Check this")
p.insert_link({"kind": fitz.LINK_URI, "from": fitz.Rect(72, 160, 250, 175), "uri": "https://example.com/"})
p.insert_text((72, 172), "example.com", fontsize=11, color=(0, 0, 1))
save(d, "annotations.pdf")

# Bookmarks: three chapters over six pages.
d = text_doc(6, label="Chapter page")
d.set_toc([[1, "Introduction", 1], [1, "Methods", 3], [2, "Samples", 4], [1, "Results", 5]])
save(d, "bookmarks.pdf")

# Says it's PDF/A-2b in its XMP (a claim for the inspectors to read, not a validated archive file).
d = text_doc(1, label="Archive")
d.set_xml_metadata(
    '<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/">'
    '<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" '
    'xmlns:pdfaid="http://www.aiim.org/pdfa/ns/id/" pdfaid:part="2" pdfaid:conformance="B"/></rdf:RDF>'
    '</x:xmpmeta><?xpacket end="w"?>'
)
save(d, "pdfa.pdf")

# Broken cross-reference: every offset is wrong, so readers must rebuild it.
b = bytearray(open(path("one-page.pdf"), "rb").read())
i = b.rfind(b"startxref")
j = b.index(b"%%EOF", i)
b[i:j] = b"startxref\n999999\n"
open(path("broken-xref.pdf"), "wb").write(b)

# Linearized ("fast web view"), if this MuPDF still writes it; else a file that only claims to be.
d = text_doc(3, label="Web")
try:
    d.save(path("linearized.pdf"), linear=True)
except Exception:
    buf = d.tobytes()
    head = buf.index(b"\n") + 1
    lin = b"1000 0 obj\n<< /Linearized 1 /L %d /O 1 /E 0 /N 3 /T 0 /H [0 0] >>\nendobj\n" % len(buf)
    open(path("linearized.pdf"), "wb").write(buf[:head] + lin + buf[head:])
d.close()

# Mixed: A4 upright, A4 sideways, Letter, and an A4 page turned with /Rotate.
d = fitz.open()
for size, label in [(A4, "A4 portrait"), (fitz.Rect(0, 0, A4.height, A4.width), "A4 landscape"), (fitz.paper_rect("letter"), "Letter")]:
    p = d.new_page(width=size.width, height=size.height)
    p.insert_text((72, 100), label, fontsize=24)
p = d.new_page(width=A4.width, height=A4.height)
p.insert_text((72, 100), "Rotated", fontsize=24)
p.set_rotation(90)
save(d, "mixed-sizes.pdf")

# CJK text, with an embedded font.
d = fitz.open()
p = d.new_page(width=A4.width, height=A4.height)
p.insert_font(fontname="cjk", fontbuffer=fitz.Font("cjk").buffer)
p.insert_text((72, 100), "你好，世界。日本語のテキスト。한국어", fontname="cjk", fontsize=20)
d.subset_fonts()
save(d, "cjk.pdf")

# Right-to-left text (Arabic and Hebrew), with a Windows font that has both.
arial = r"C:\Windows\Fonts\arial.ttf"
d = fitz.open()
p = d.new_page(width=A4.width, height=A4.height)
p.insert_font(fontname="ar", fontfile=arial)
p.insert_text((72, 100), "مرحبا بالعالم", fontname="ar", fontsize=20)
p.insert_text((72, 140), "שלום עולם", fontname="ar", fontsize=20)
d.subset_fonts()
save(d, "rtl.pdf")

open(path("empty.pdf"), "wb").close()
open(path("fake.pdf"), "w").write("This is a text file with a .pdf name.\n")

for f in sorted(os.listdir(OUT)):
    print(f, os.path.getsize(path(f)))
