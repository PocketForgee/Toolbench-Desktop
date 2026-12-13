import { ToolError } from "../../core/types";
import { colorOf, PRINT_FIELDS, str, type Design, type El } from "../_lib/design";
import { inkOn } from "../_lib/graphic";
import { makerTool } from "../_lib/maker";

type Opt = {
  name: string;
  title: string;
  company: string;
  phone: string;
  email: string;
  website: string;
  address: string;
  style: string;
  color: string;
  size: string;
  back: boolean;
  print: string;
};

const SIZES: Record<string, [number, number]> = { eu: [85, 55], us: [88.9, 50.8] };
const GREY = "#55515e";

export function cards(o: Opt): Design[] {
  const [W, H] = Object.hasOwn(SIZES, String(o.size)) ? SIZES[String(o.size)]! : SIZES.eu!;
  const c = colorOf(o.color, "#2b4c7e");
  const on = inkOn(c);
  const name = str(o.name, 60);
  if (!name) throw new ToolError("Add your name.");
  const company = str(o.company, 60);
  const contacts = [o.phone, o.email, o.website, o.address].map((v) => str(v, 90)).filter(Boolean);
  const els: El[] = [];
  const contact = (y: number, color = GREY, align: "left" | "center" = "left") =>
    els.push({ t: "text", x: 6, y, w: W - 12, text: contacts.join("\n"), size: 7, color, align, max: 4 });
  let bg = "#ffffff";
  if (o.style === "band") {
    els.push({ t: "rect", x: 0, y: 0, w: W, h: 17, fill: c });
    if (company)
      els.push({ t: "text", x: 6, y: 5.5, w: W - 12, text: company, size: 11, bold: true, color: on, max: 1 });
    els.push({ t: "text", x: 6, y: 21, w: W - 12, text: name, size: 12, bold: true, max: 1 });
    els.push({ t: "text", x: 6, y: 26.5, w: W - 12, text: str(o.title, 60), size: 8, color: c, max: 1 });
    contact(H - 6 - contacts.length * 3.26);
  } else if (o.style === "bold") {
    bg = c;
    els.push({
      t: "text",
      x: 6,
      y: 9,
      w: W - 12,
      text: name,
      size: 14,
      bold: true,
      color: on,
      align: "center",
      max: 1,
    });
    els.push({
      t: "text",
      x: 6,
      y: 16,
      w: W - 12,
      text: [str(o.title, 60), company].filter(Boolean).join(" · "),
      size: 8,
      color: on,
      align: "center",
      max: 2,
    });
    els.push({ t: "line", x: W / 2 - 8, y: 25, w: 16, h: 0, stroke: on, sw: 1 });
    contact(H - 6 - contacts.length * 3.26, on, "center");
  } else {
    if (company) els.push({ t: "text", x: 6, y: 6, w: W - 12, text: company, size: 8, bold: true, color: c, max: 1 });
    els.push({ t: "text", x: 6, y: 17, w: W - 12, text: name, size: 13, bold: true, max: 1 });
    els.push({ t: "text", x: 6, y: 23.5, w: W - 12, text: str(o.title, 60), size: 8, color: GREY, max: 1 });
    els.push({ t: "line", x: 6, y: 30.5, w: 14, h: 0, stroke: c, sw: 1.5 });
    contact(H - 5 - contacts.length * 3.26);
  }
  const front: Design = { w: W, h: H, bg, els };
  if (!o.back) return [front];
  const back: Design = {
    w: W,
    h: H,
    bg: c,
    els: [
      {
        t: "text",
        x: 6,
        y: H / 2 - 6,
        w: W - 12,
        text: company || name,
        size: 15,
        bold: true,
        color: on,
        align: "center",
        max: 1,
      },
      {
        t: "text",
        x: 6,
        y: H / 2 + 2,
        w: W - 12,
        text: str(o.website, 90),
        size: 7.5,
        color: on,
        align: "center",
        max: 1,
      },
    ],
  };
  return [front, back];
}

// Check: the classic card puts the company above the name and the contacts at the bottom, 6 mm in.
export default makerTool<Opt>({
  id: "business-card-maker",
  name: "Business Card Maker",
  category: "Design",
  keywords: ["business card", "visiting card", "card maker", "printable business card", "contact card"],
  about:
    "Design a business card in three styles with your name, role, company and contacts, at the standard 85 × 55 mm or US 3.5 × 2 in. Save a print-ready PDF (with bleed and crop marks for a print shop, or ten to an A4 sheet to cut at home), PNG or SVG.",
  options: {
    defaults: {
      name: "Asha Verma",
      title: "Product Designer",
      company: "Northwind Studio",
      phone: "+91 98765 43210",
      email: "asha@northwind.studio",
      website: "northwind.studio",
      address: "",
      style: "classic",
      color: "#2b4c7e",
      size: "eu",
      back: false,
      print: "plain",
    },
    fields: [
      { key: "name", label: "Name", type: "text" },
      { key: "title", label: "Role", type: "text" },
      { key: "company", label: "Company", type: "text" },
      { key: "phone", label: "Phone", type: "text" },
      { key: "email", label: "Email", type: "text" },
      { key: "website", label: "Website", type: "text" },
      { key: "address", label: "Address (one line)", type: "text" },
      {
        key: "style",
        label: "Style",
        type: "segmented",
        choices: [
          ["classic", "Classic"],
          ["band", "Band"],
          ["bold", "Bold"],
        ],
      },
      { key: "color", label: "Colour", type: "color" },
      {
        key: "size",
        label: "Size",
        type: "segmented",
        choices: [
          ["eu", "85 × 55 mm"],
          ["us", "3.5 × 2 in"],
        ],
      },
      { key: "back", label: "Add a back with the company name", type: "toggle" },
      ...PRINT_FIELDS,
    ],
  },
  designs: cards,
  file: (o) => `Business card ${str(o.name, 60)}`,
  examples: [
    {
      name: "classic card",
      input: null,
      expect: (s) => s.includes("Asha Verma") && s.includes("Northwind Studio") && s.includes('width="85mm"'),
    },
    {
      name: "edge: US size with a back",
      input: null,
      opts: { size: "us", back: true },
      expect: (s) => s.includes('width="88.9mm"') && s.split("Northwind Studio").length === 3,
    },
    { name: "invalid: no name", input: null, opts: { name: " " }, error: "Add your name" },
  ],
});
