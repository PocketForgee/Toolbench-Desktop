import { need, pagesField, pdfTool } from "../_lib/pdftool";

type Opt = {
  header: string;
  headerAt: string;
  footer: string;
  footerAt: string;
  size: number;
  color: string;
  margin: number;
  pages: string;
};

export default pdfTool<Opt>({
  id: "pdf-header-and-footer",
  name: "PDF Header & Footer",
  keywords: [
    "pdf header and footer",
    "add header to pdf",
    "add footer to pdf",
    "pdf running header",
    "company name on every pdf page",
  ],
  about:
    "Put a line of text at the top and bottom of every page: a title, a company name, Page 3 of 12. {page} is the page number, {pages} the page count, {file} the file name.",
  options: {
    defaults: {
      header: "{file}",
      headerAt: "l",
      footer: "Page {page} of {pages}",
      footerAt: "c",
      size: 9,
      color: "#444444",
      margin: 10,
      pages: "all",
    },
    fields: [
      {
        key: "header",
        label: "Header",
        type: "text",
        multiline: true,
        hint: "{page} is the page number, {pages} the page count, {file} the file name.",
      },
      {
        key: "headerAt",
        label: "Header sits",
        type: "segmented",
        choices: [
          ["l", "Left"],
          ["c", "Middle"],
          ["r", "Right"],
        ],
      },
      { key: "footer", label: "Footer", type: "text", multiline: true },
      {
        key: "footerAt",
        label: "Footer sits",
        type: "segmented",
        choices: [
          ["l", "Left"],
          ["c", "Middle"],
          ["r", "Right"],
        ],
      },
      { key: "size", label: "Size", type: "number", min: 6, max: 48, unit: "pt" },
      { key: "color", label: "Colour", type: "color" },
      { key: "margin", label: "From the edge", type: "number", min: 0, max: 100, unit: "mm" },
      pagesField("Pages", "all"),
    ],
  },
  op: (o) => {
    const marks = [
      o.header.trim() && {
        text: o.header,
        at: "t" + o.headerAt,
        size: o.size,
        color: o.color,
        margin: o.margin,
        role: "header",
      },
      o.footer.trim() && {
        text: o.footer,
        at: "b" + o.footerAt,
        size: o.size,
        color: o.color,
        margin: o.margin,
        role: "footer",
      },
    ].filter(Boolean);
    if (!marks.length) need("", "a header or a footer");
    return { op: "stamp", pages: o.pages, marks };
  },
  checks: [
    "the file name top left and Page n of N at the foot read back on every page (engine golden marks_land_on_every_page)",
    "edge: line breaks in the text make two lines",
    "invalid: no header and no footer asks for one",
  ],
});
