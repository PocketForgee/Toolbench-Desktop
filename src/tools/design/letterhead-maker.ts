import { ToolError } from "../../core/types";
import { colorOf, str, type Design, type El } from "../_lib/design";
import { inkOn } from "../_lib/graphic";
import { makerTool } from "../_lib/maker";

type Opt = {
  company: string;
  tagline: string;
  address: string;
  contact: string;
  legal: string;
  body: string;
  style: string;
  color: string;
};

const [W, H, M] = [210, 297, 20];
const GREY = "#5d5869";

export function letterhead(o: Opt): Design {
  const c = colorOf(o.color, "#1e40af");
  const company = str(o.company, 80);
  if (!company) throw new ToolError("Add the company or your name.");
  const contact = str(o.contact, 200);
  const els: El[] = [];
  let top: number;
  if (o.style === "band") {
    const on = inkOn(c);
    els.push({ t: "rect", x: 0, y: 0, w: W, h: 32, fill: c });
    els.push({ t: "text", x: M, y: 9, w: 110, text: company, size: 18, bold: true, color: on, max: 1 });
    els.push({ t: "text", x: M, y: 18.5, w: 110, text: str(o.tagline, 100), size: 9, color: on, max: 1 });
    els.push({ t: "text", x: W - M - 60, y: 9, w: 60, text: contact, size: 8, color: on, align: "right", max: 4 });
    top = 46;
  } else if (o.style === "center") {
    els.push({
      t: "text",
      x: M,
      y: 14,
      w: W - 2 * M,
      text: company,
      size: 20,
      bold: true,
      color: c,
      align: "center",
      max: 1,
    });
    els.push({
      t: "text",
      x: M,
      y: 23.5,
      w: W - 2 * M,
      text: str(o.tagline, 100),
      size: 9.5,
      color: GREY,
      align: "center",
      max: 1,
    });
    els.push({
      t: "text",
      x: M,
      y: 29.5,
      w: W - 2 * M,
      text: contact.replace(/\n/g, "  ·  "),
      size: 8,
      color: GREY,
      align: "center",
      max: 2,
    });
    els.push({ t: "line", x: M, y: 38, w: W - 2 * M, h: 0, stroke: c, sw: 1.2 });
    top = 48;
  } else {
    els.push({ t: "rect", x: M, y: 14, w: 3, h: 15, fill: c });
    els.push({ t: "text", x: M + 7, y: 14, w: 100, text: company, size: 18, bold: true, max: 1 });
    els.push({ t: "text", x: M + 7, y: 23.3, w: 100, text: str(o.tagline, 100), size: 9, color: c, max: 1 });
    els.push({ t: "text", x: W - M - 60, y: 14, w: 60, text: contact, size: 8, color: GREY, align: "right", max: 4 });
    els.push({ t: "line", x: M, y: 36, w: W - 2 * M, h: 0, stroke: "#d6d2dc", sw: 0.6 });
    top = 48;
  }
  // The footer: address and registration details, above a thin line in the brand colour.
  const foot = [str(o.address, 200).replace(/\n/g, ", "), str(o.legal, 200)].filter(Boolean).join("\n");
  els.push({ t: "line", x: M, y: H - 22, w: W - 2 * M, h: 0, stroke: c, sw: 0.8 });
  els.push({ t: "text", x: M, y: H - 19, w: W - 2 * M, text: foot, size: 7.5, color: GREY, align: "center", max: 3 });
  const body = str(o.body, 6000);
  if (body)
    els.push({
      t: "text",
      x: M + 5,
      y: top,
      w: W - 2 * M - 10,
      text: body,
      size: 10.5,
      max: Math.floor((H - 30 - top) / (10.5 * 1.32 * (25.4 / 72))),
    });
  return { w: W, h: H, bg: "#ffffff", els };
}

export default makerTool<Opt>({
  id: "letterhead-maker",
  name: "Letterhead Maker",
  category: "Design",
  keywords: [
    "letterhead",
    "company letterhead",
    "letter pad",
    "business letterhead",
    "printable letterhead",
    "official letter format",
  ],
  about:
    "Make an A4 letterhead with your company name, tagline, contacts and a footer with the address and registration numbers, in three styles. Leave the letter blank to print a pad, or type it in and save the finished letter as a PDF.",
  options: {
    defaults: {
      company: "Northwind Traders",
      tagline: "Quality spices since 1998",
      address: "Plot 21, MIDC Industrial Area\nPune 411019, Maharashtra",
      contact: "+91 20 2712 3456\nhello@northwind.in\nnorthwind.in",
      legal: "GSTIN 27ABCDE1234F1Z5 · CIN U51909PN1998PTC123456",
      body: "",
      style: "left",
      color: "#1e40af",
    },
    fields: [
      { key: "company", label: "Company or name", type: "text" },
      { key: "tagline", label: "Tagline", type: "text" },
      { key: "contact", label: "Contacts (phone, email, website, one per line)", type: "text", multiline: true },
      { key: "address", label: "Address (footer)", type: "text", multiline: true },
      { key: "legal", label: "Registration numbers (footer)", type: "text" },
      { key: "body", label: "Letter (optional; empty prints a blank pad)", type: "text", multiline: true },
      {
        key: "style",
        label: "Style",
        type: "segmented",
        choices: [
          ["left", "Left"],
          ["center", "Centred"],
          ["band", "Band"],
        ],
      },
      { key: "color", label: "Colour", type: "color" },
    ],
  },
  designs: (o) => [letterhead(o)],
  file: (o) => `Letterhead ${str(o.company, 60)}`,
  scale: 2,
  examples: [
    {
      name: "blank pad",
      input: null,
      expect: (s) => s.includes("Northwind Traders") && s.includes("GSTIN 27ABCDE1234F1Z5"),
    },
    {
      name: "edge: centred with a letter",
      input: null,
      opts: { style: "center", body: "Dear Sir,\n\nThank you." },
      expect: (s) => s.includes("Dear Sir,"),
    },
    { name: "invalid: no company", input: null, opts: { company: "" }, error: "company" },
  ],
});
