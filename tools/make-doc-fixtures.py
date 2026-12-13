"""Makes fixtures/docs: small Word, PowerPoint, Excel, EPUB, HTML, Markdown and text files for the
"to PDF" tools. Needs python-docx, python-pptx and openpyxl. Run from the repo root."""

import datetime
import os
import zipfile

from docx import Document
from docx.shared import Mm
from openpyxl import Workbook
from pptx import Presentation
from pptx.util import Inches

OUT = "fixtures/docs"
PIC = "fixtures/images/orient-1.jpg"
os.makedirs(OUT, exist_ok=True)

# Word: title, headings, a paragraph, both kinds of list, a table, a picture, a page break.
d = Document()
d.add_heading("Quarterly Report", 0)
d.add_heading("Summary", 1)
d.add_paragraph("Sales grew in every region this quarter, led by the north.")
for t in ["First point", "Second point"]:
    d.add_paragraph(t, style="List Bullet")
for t in ["Step one", "Step two"]:
    d.add_paragraph(t, style="List Number")
tb = d.add_table(rows=3, cols=2)
for r, row in enumerate([["Region", "Sales"], ["North", "1,200"], ["South", "980"]]):
    for c, v in enumerate(row):
        tb.cell(r, c).text = v
d.add_picture(PIC, width=Mm(40))
d.add_page_break()
d.add_heading("Details", 1)
d.add_paragraph("Café prices rose 3% — Zürich and Kraków were steady.")
d.save(f"{OUT}/report.docx")

# PowerPoint: a title slide, a bullet slide, a table and a picture.
p = Presentation()
s = p.slides.add_slide(p.slide_layouts[0])
s.shapes.title.text = "Launch Plan"
s.placeholders[1].text = "December 2026"
s = p.slides.add_slide(p.slide_layouts[1])
s.shapes.title.text = "Goals"
body = s.placeholders[1].text_frame
body.text = "Ship the app"
q = body.add_paragraph()
q.text = "Android first"
q.level = 1
s = p.slides.add_slide(p.slide_layouts[5])
s.shapes.title.text = "Numbers"
t = s.shapes.add_table(2, 2, Inches(1), Inches(2), Inches(4), Inches(1)).table
for r, row in enumerate([["Tools", "Built"], ["1000", "767"]]):
    for c, v in enumerate(row):
        t.cell(r, c).text = v
s = p.slides.add_slide(p.slide_layouts[6])
s.shapes.add_picture(PIC, Inches(1), Inches(1), width=Inches(3))
p.save(f"{OUT}/slides.pptx")

# Excel: numbers, a date, text, a boolean, a formula, a second sheet and a hidden one.
wb = Workbook()
ws = wb.active
ws.title = "Sales"
ws.append(["Region", "Amount", "Date", "Paid"])
ws.append(["North", 1200.5, datetime.date(2026, 12, 1), True])
ws.append(["South", 980, datetime.date(2026, 12, 2), False])
ws.append(["Total", "=B2+B3", None, None])
ws2 = wb.create_sheet("Notes")
ws2["B2"] = "Checked by finance"
wb.create_sheet("Hidden").sheet_state = "hidden"
wb.save(f"{OUT}/sales.xlsx")

# EPUB: two chapters, one with a picture, a non-linear page left out.
with open(PIC, "rb") as f:
    jpg = f.read()
with zipfile.ZipFile(f"{OUT}/book.epub", "w") as z:
    z.writestr(zipfile.ZipInfo("mimetype"), "application/epub+zip")
    z.writestr("META-INF/container.xml", '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>')
    z.writestr("OEBPS/content.opf", '<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">tk-1</dc:identifier><dc:title>The Small Book</dc:title><dc:language>en</dc:language></metadata><manifest><item id="c1" href="text/ch1.xhtml" media-type="application/xhtml+xml"/><item id="c2" href="text/ch2.xhtml" media-type="application/xhtml+xml"/><item id="x" href="text/extra.xhtml" media-type="application/xhtml+xml"/><item id="p" href="images/pic.jpg" media-type="image/jpeg"/></manifest><spine><itemref idref="c1"/><itemref idref="x" linear="no"/><itemref idref="c2"/></spine></package>')
    z.writestr("OEBPS/text/ch1.xhtml", '<?xml version="1.0"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title>One</title></head><body><h1>Chapter One</h1><p>It was a quiet morning.</p><p><img src="../images/pic.jpg" alt="A photo"/></p></body></html>')
    z.writestr("OEBPS/text/ch2.xhtml", '<?xml version="1.0"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title>Two</title></head><body><h1>Chapter Two</h1><p onclick="steal()">The end came <a href="javascript:steal()">soon</a> after.<script>steal()</script></p><table><tr><td colspan="2" style="x">Wide</td></tr></table></body></html>')
    z.writestr("OEBPS/text/extra.xhtml", '<html><body><p>Not in reading order</p></body></html>')
    z.writestr("OEBPS/images/pic.jpg", jpg)

with open(f"{OUT}/page.html", "w", encoding="utf-8") as f:
    f.write('<!doctype html><html><head><title>Price List</title><style>h1{color:red}</style></head><body><h1>Price List</h1><p>All prices <b>include</b> tax.</p><ul><li>Tea</li><li>Coffee</li></ul><table><tr><th>Item</th><th>Price</th></tr><tr><td>Tea</td><td>2.50</td></tr></table><script>alert(1)</script></body></html>')
with open(f"{OUT}/notes.md", "w", encoding="utf-8") as f:
    f.write("# Meeting Notes\n\nWe agreed on **three** things:\n\n1. Ship\n2. Test\n3. Rest\n\n| Who | Task |\n|-----|------|\n| Asha | Docs |\n\n```\nnpm run build\n```\n")
with open(f"{OUT}/letter.txt", "w", encoding="utf-8") as f:
    f.write("Dear Sam,\n\nThank you for the café visit.\nIt was lovely.\n\nBest,\nAsha\n")
print("ok")
