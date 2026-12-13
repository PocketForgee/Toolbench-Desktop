import { ToolError } from "../../core/types";
import { colorOf, PRINT_FIELDS, str, type Design, type El } from "../_lib/design";
import { inkOn } from "../_lib/graphic";
import { makerTool } from "../_lib/maker";

type Opt = {
  org: string;
  name: string;
  role: string;
  id: string;
  extra: string;
  color: string;
  layout: string;
  print: string;
};

const [LONG, SHORT] = [85.6, 54]; // ID-1, the bank-card size

/** A blank box where a printed or glued photo goes. */
const photo = (x: number, y: number): El[] => [
  { t: "rect", x, y, w: 22, h: 27, fill: "#f1eff4", stroke: "#b9b4c2", sw: 0.5, r: 1 },
  { t: "text", x, y: y + 11.5, w: 22, text: "Photo", size: 6.5, color: "#8a8594", align: "center" },
];

export function idCard(o: Opt): Design {
  const c = colorOf(o.color, "#0f766e");
  const on = inkOn(c);
  const name = str(o.name, 60);
  if (!name) throw new ToolError("Add the card holder's name.");
  const org = str(o.org, 60);
  const lines = [str(o.id, 40) && `ID: ${str(o.id, 40)}`, ...str(o.extra, 300).split("\n")].filter(Boolean).join("\n");
  if (o.layout === "portrait") {
    const [W, H] = [SHORT, LONG];
    return {
      w: W,
      h: H,
      bg: "#ffffff",
      els: [
        { t: "rect", x: 0, y: 0, w: W, h: 14, fill: c },
        { t: "text", x: 3, y: 4.5, w: W - 6, text: org, size: 9, bold: true, color: on, align: "center", max: 1 },
        ...photo((W - 22) / 2, 18),
        { t: "text", x: 3, y: 48, w: W - 6, text: name, size: 11, bold: true, align: "center", max: 2 },
        { t: "text", x: 3, y: 55, w: W - 6, text: str(o.role, 60), size: 8, color: c, align: "center", max: 1 },
        { t: "text", x: 4, y: 61, w: W - 8, text: lines, size: 6.5, color: "#44404d", align: "center", max: 5 },
        { t: "rect", x: 0, y: H - 4, w: W, h: 4, fill: c },
      ],
    };
  }
  const [W, H] = [LONG, SHORT];
  return {
    w: W,
    h: H,
    bg: "#ffffff",
    els: [
      { t: "rect", x: 0, y: 0, w: W, h: 12, fill: c },
      { t: "text", x: 5, y: 3.7, w: W - 10, text: org, size: 9, bold: true, color: on, max: 1 },
      ...photo(5, 16),
      { t: "text", x: 31, y: 16.5, w: W - 36, text: name, size: 11, bold: true, max: 2 },
      { t: "text", x: 31, y: 22.8, w: W - 36, text: str(o.role, 60), size: 8, color: c, max: 1 },
      { t: "text", x: 31, y: 28.5, w: W - 36, text: lines, size: 6.5, color: "#44404d", max: 5 },
      { t: "rect", x: 0, y: H - 4, w: W, h: 4, fill: c },
    ],
  };
}

export default makerTool<Opt>({
  id: "id-card-maker",
  name: "ID Card Maker",
  category: "Design",
  keywords: ["id card", "identity card", "employee id card", "student id card", "badge maker", "printable id"],
  about:
    "Make an ID card at the bank-card size (85.6 × 54 mm), across or upright, with the organisation, name, role, ID number and any extra lines such as blood group or valid till, and a box for the photo. Print one, or eight to an A4 sheet.",
  options: {
    defaults: {
      org: "Greenfield Public School",
      name: "Kabir Singh",
      role: "Class 9 · Section B",
      id: "GPS-2026-0412",
      extra: "Blood group: O+\nValid till: March 2027\nEmergency: +91 98765 43210",
      color: "#0f766e",
      layout: "landscape",
      print: "plain",
    },
    fields: [
      { key: "org", label: "Organisation", type: "text" },
      { key: "name", label: "Name", type: "text" },
      { key: "role", label: "Role, class or department", type: "text" },
      { key: "id", label: "ID number", type: "text" },
      { key: "extra", label: "More lines (up to 4)", type: "text", multiline: true },
      { key: "color", label: "Colour", type: "color" },
      {
        key: "layout",
        label: "Layout",
        type: "segmented",
        choices: [
          ["landscape", "Across"],
          ["portrait", "Upright"],
        ],
      },
      ...PRINT_FIELDS,
    ],
  },
  designs: (o) => [idCard(o)],
  file: (o) => `ID card ${str(o.name, 60)}`,
  examples: [
    {
      name: "school card",
      input: null,
      expect: (s) => s.includes("Kabir Singh") && s.includes("ID: GPS-2026-0412") && s.includes("Photo"),
    },
    { name: "edge: upright", input: null, opts: { layout: "portrait" }, expect: (s) => s.includes('width="54mm"') },
    { name: "invalid: no name", input: null, opts: { name: "" }, error: "card holder" },
  ],
});
