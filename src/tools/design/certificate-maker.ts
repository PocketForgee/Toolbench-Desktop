import { ToolError } from "../../core/types";
import { colorOf, PRINT_FIELDS, str, textH, type Design, type El } from "../_lib/design";
import { makerTool } from "../_lib/maker";

type Opt = {
  title: string;
  lead: string;
  name: string;
  body: string;
  org: string;
  date: string;
  signers: string;
  style: string;
  color: string;
  print: string;
};

const [W, H] = [297, 210];
const GREY = "#5d5869";

export function certificate(o: Opt): Design {
  const c = colorOf(o.color, "#2b4c7e");
  const name = str(o.name, 80);
  if (!name) throw new ToolError("Add the name of the person it's for.");
  const signers = str(o.signers, 300)
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 3);
  const modern = o.style === "modern";
  const x0 = modern ? 70 : 30;
  const tw = W - x0 - 30;
  const align = modern ? "left" : "center";
  const els: El[] = modern
    ? [
        { t: "rect", x: 0, y: 0, w: 46, h: H, fill: c },
        { t: "rect", x: 46, y: 0, w: 4, h: H, fill: "#e8e4ee" },
      ]
    : [
        { t: "rect", x: 10, y: 10, w: W - 20, h: H - 20, stroke: c, sw: 2.4 },
        { t: "rect", x: 14, y: 14, w: W - 28, h: H - 28, stroke: c, sw: 0.6 },
      ];
  let y = modern ? 34 : 30;
  const add = (text: string, size: number, opts: Partial<Extract<El, { t: "text" }>> = {}, gap = 5) => {
    if (!text) return;
    const e = { t: "text" as const, x: x0, y, w: tw, text, size, align: align as "left" | "center", ...opts };
    els.push(e);
    y += textH(e) + gap;
  };
  add(str(o.org, 80), 11, { bold: true, color: GREY, max: 1 }, 6);
  add(str(o.title, 80), 30, { bold: true, color: c, max: 2 }, 8);
  add(str(o.lead, 120), 13, { color: GREY, max: 2 }, 6);
  add(name, 34, { bold: true, max: 2 }, 4);
  els.push({ t: "line", x: modern ? x0 : W / 2 - 40, y, w: 80, h: 0, stroke: c, sw: 1 });
  y += 7;
  add(str(o.body, 400), 13, { max: 4 }, 0);
  // Date and signatures along the bottom.
  const cols = [
    str(o.date, 60) ? { top: str(o.date, 60), label: "Date" } : null,
    ...signers.map((s) => ({ top: "", label: s })),
  ].filter((v): v is { top: string; label: string } => !!v);
  const cw = Math.min(70, tw / Math.max(1, cols.length) - 10);
  const span = cols.length * cw + (cols.length - 1) * 16;
  let cx = modern ? x0 : (W - span) / 2;
  for (const col of cols) {
    if (col.top) els.push({ t: "text", x: cx, y: 160, w: cw, text: col.top, size: 11, align: "center", max: 1 });
    els.push({ t: "line", x: cx, y: 167, w: cw, h: 0, stroke: "#9a96a3", sw: 0.6 });
    els.push({ t: "text", x: cx, y: 169.5, w: cw, text: col.label, size: 9, color: GREY, align: "center", max: 2 });
    cx += cw + 16;
  }
  return { w: W, h: H, bg: "#ffffff", els };
}

export default makerTool<Opt>({
  id: "certificate-maker",
  name: "Certificate Maker",
  category: "Design",
  keywords: [
    "certificate maker",
    "certificate of completion",
    "award certificate",
    "appreciation certificate",
    "printable certificate",
  ],
  about:
    "Make one certificate on landscape A4: the title, the person's name, what it's for, the organisation, the date and up to three signature lines, in a framed or modern style. Save a print PDF, PNG or SVG. For a whole list of names, use Certificate Bulk Generator.",
  options: {
    defaults: {
      title: "Certificate of Achievement",
      lead: "This is proudly presented to",
      name: "Asha Verma",
      body: "for outstanding work on the Science Fair project “Clean Water for All”.",
      org: "Greenfield Public School",
      date: "12 December 2026",
      signers: "R. Iyer, Principal\nM. Das, Science Head",
      style: "classic",
      color: "#2b4c7e",
      print: "plain",
    },
    fields: [
      { key: "title", label: "Title", type: "text" },
      { key: "lead", label: "Line above the name", type: "text" },
      { key: "name", label: "Name", type: "text" },
      { key: "body", label: "What it's for", type: "text", multiline: true },
      { key: "org", label: "Organisation", type: "text" },
      { key: "date", label: "Date", type: "text" },
      { key: "signers", label: "Signatures, one per line (up to 3)", type: "text", multiline: true },
      {
        key: "style",
        label: "Style",
        type: "segmented",
        choices: [
          ["classic", "Framed"],
          ["modern", "Modern"],
        ],
      },
      { key: "color", label: "Colour", type: "color" },
      ...PRINT_FIELDS.map((f) => ({ ...f, choices: f.choices.filter(([k]) => k !== "sheet") })),
    ],
  },
  designs: (o) => [certificate(o)],
  file: (o) => `Certificate ${str(o.name, 60)}`,
  scale: 2,
  examples: [
    {
      name: "framed",
      input: null,
      expect: (s) => s.includes("Asha Verma") && s.includes("R. Iyer, Principal") && s.includes('width="297mm"'),
    },
    {
      name: "edge: modern, no signers",
      input: null,
      opts: { style: "modern", signers: "" },
      expect: (s) => s.includes("Date"),
    },
    { name: "invalid: no name", input: null, opts: { name: "" }, error: "name of the person" },
  ],
});
