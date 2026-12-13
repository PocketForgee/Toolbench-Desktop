import { need, pagesField, pdfTool } from "../_lib/pdftool";

type Opt = { date: string; format: string; label: string; at: string; size: number; color: string; pages: string };

export default pdfTool<Opt>({
  id: "add-date-to-pdf",
  name: "Add Date to PDF",
  keywords: [
    "add date to pdf",
    "date stamp pdf",
    "stamp today's date on pdf",
    "pdf date stamp",
    "put date on document",
  ],
  about:
    "Stamp a date on a PDF, today's or any other, in the format you need. Handy for forms, receipts and signed copies.",
  options: {
    defaults: { date: "", format: "long", label: "Date: ", at: "tr", size: 11, color: "#1a1a1a", pages: "1" },
    fields: [
      { key: "date", label: "Date (empty for today)", type: "date" },
      {
        key: "format",
        label: "Format",
        type: "select",
        choices: [
          ["long", "13 December 2026"],
          ["short", "13 Dec 2026"],
          ["iso", "2026-12-13"],
          ["dmy", "13/12/2026"],
          ["mdy", "12/13/2026"],
        ],
      },
      { key: "label", label: "Before the date", type: "text", placeholder: "Date: " },
      {
        key: "at",
        label: "Where",
        type: "select",
        choices: [
          ["tl", "Top left"],
          ["tc", "Top middle"],
          ["tr", "Top right"],
          ["c", "Middle"],
          ["bl", "Bottom left"],
          ["bc", "Bottom middle"],
          ["br", "Bottom right"],
        ],
      },
      { key: "size", label: "Size", type: "number", min: 6, max: 72, unit: "pt" },
      { key: "color", label: "Colour", type: "color" },
      pagesField("Pages", "1"),
    ],
  },
  op: (o) => {
    const d = new Date((o.date || new Date().toISOString().slice(0, 10)) + "T12:00:00");
    if (isNaN(+d)) need("", "a date");
    const p = (n: number) => String(n).padStart(2, "0");
    const v =
      {
        long: d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }),
        short: d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }),
        iso: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`,
        dmy: `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`,
        mdy: `${p(d.getMonth() + 1)}/${p(d.getDate())}/${d.getFullYear()}`,
      }[o.format] ?? "";
    return { op: "stamp", pages: o.pages, marks: [{ text: o.label + v, at: o.at, size: o.size, color: o.color }] };
  },
  checks: [
    "a stamped line reads back from the page it was put on (engine golden marks_land_on_every_page)",
    "edge: no date picked stamps today's",
    "invalid: a page range past the end says the PDF has fewer pages",
  ],
});
