import { ToolError } from "../../core/types";
import { colorOf, PRINT_FIELDS, str, textH, type Design, type El } from "../_lib/design";
import { inkOn } from "../_lib/graphic";
import { makerTool } from "../_lib/maker";

type Opt = {
  lead: string;
  title: string;
  details: string;
  note: string;
  rsvp: string;
  style: string;
  color: string;
  size: string;
  print: string;
};

const SIZES: Record<string, [number, number]> = { "5x7": [127, 177.8], a5: [148, 210], square: [150, 150] };

/** Text blocks stacked from `y`, each `gap` mm apart; returns the elements and where they end. */
function stack(items: Omit<Extract<El, { t: "text" }>, "t" | "y">[], y: number, gap: number) {
  const els: El[] = [];
  for (const it of items) {
    if (!it.text) continue;
    els.push({ t: "text", ...it, y });
    y += textH(it) + gap;
  }
  return { els, y };
}

export function invitation(o: Opt): Design {
  const [W, H] = Object.hasOwn(SIZES, String(o.size)) ? SIZES[String(o.size)]! : SIZES["5x7"]!;
  const c = colorOf(o.color, "#9d3c5b");
  const title = str(o.title, 120);
  if (!title) throw new ToolError("Add what the event is, like “Asha's 30th Birthday”.");
  const m = W * 0.12;
  const tw = W - 2 * m;
  const body = (y: number, ink: string, accent: string) =>
    stack(
      [
        { x: m, w: tw, text: str(o.details, 400), size: 11, color: ink, align: "center", max: 6 },
        { x: m, w: tw, text: str(o.note, 300), size: 9.5, color: ink, align: "center", max: 4 },
        { x: m, w: tw, text: str(o.rsvp, 120), size: 9, bold: true, color: accent, align: "center", max: 2 },
      ],
      y,
      6,
    ).els;
  if (o.style === "modern") {
    const top = H * 0.42;
    const on = inkOn(c);
    const head = stack(
      [
        { x: m, w: tw, text: str(o.lead, 80), size: 10, color: on, align: "center", max: 1 },
        { x: m, w: tw, text: title, size: 24, bold: true, color: on, align: "center", max: 3 },
      ],
      0,
      4,
    );
    const shift = (top - head.y) / 2;
    return {
      w: W,
      h: H,
      bg: "#ffffff",
      els: [
        { t: "rect", x: 0, y: 0, w: W, h: top, fill: c },
        ...head.els.map((e) => ({ ...e, y: e.y + shift })),
        ...body(top + 14, "#2b2838", c),
      ],
    };
  }
  const head = stack(
    [
      { x: m, w: tw, text: str(o.lead, 80), size: 10, color: "#5d5869", align: "center", max: 1 },
      { x: m, w: tw, text: title, size: 24, bold: true, color: c, align: "center", max: 3 },
    ],
    H * 0.18,
    5,
  );
  const frame: El[] =
    o.style === "corners"
      ? [
          { t: "ellipse", x: -W * 0.18, y: -W * 0.18, w: W * 0.42, h: W * 0.42, fill: c },
          { t: "ellipse", x: W - W * 0.24, y: H - W * 0.24, w: W * 0.42, h: W * 0.42, fill: c },
        ]
      : [
          { t: "rect", x: 6, y: 6, w: W - 12, h: H - 12, stroke: c, sw: 1.6 },
          { t: "rect", x: 8.5, y: 8.5, w: W - 17, h: H - 17, stroke: c, sw: 0.5 },
        ];
  return {
    w: W,
    h: H,
    bg: "#ffffff",
    els: [
      ...frame,
      ...head.els,
      { t: "line", x: W / 2 - 10, y: head.y + 2, w: 20, h: 0, stroke: c, sw: 1 },
      ...body(head.y + 10, "#2b2838", c),
    ],
  };
}

export default makerTool<Opt>({
  id: "invitation-card-maker",
  name: "Invitation Card Maker",
  category: "Design",
  keywords: [
    "invitation card",
    "party invitation",
    "birthday invite",
    "wedding invitation",
    "event invite maker",
    "printable invitation",
  ],
  about:
    "Make an invitation for a birthday, wedding, party or event: the occasion, the when and where, a note and how to reply, in three styles at 5 × 7 in, A5 or square. Save a print PDF with bleed, or a PNG to send on WhatsApp.",
  options: {
    defaults: {
      lead: "You're invited to",
      title: "Asha's 30th Birthday",
      details: "Saturday, 9 January 2027\n7:00 pm onwards\nThe Garden Room, 14 Lake Road, Pune",
      note: "Dinner, music and cake. Come as you are!",
      rsvp: "RSVP to Kabir · +91 98765 43210",
      style: "classic",
      color: "#9d3c5b",
      size: "5x7",
      print: "plain",
    },
    fields: [
      { key: "lead", label: "Line above the title", type: "text" },
      { key: "title", label: "Title", type: "text" },
      { key: "details", label: "Date, time and place", type: "text", multiline: true },
      { key: "note", label: "A note", type: "text", multiline: true },
      { key: "rsvp", label: "RSVP", type: "text" },
      {
        key: "style",
        label: "Style",
        type: "segmented",
        choices: [
          ["classic", "Frame"],
          ["modern", "Block"],
          ["corners", "Corners"],
        ],
      },
      { key: "color", label: "Colour", type: "color" },
      {
        key: "size",
        label: "Size",
        type: "segmented",
        choices: [
          ["5x7", "5 × 7 in"],
          ["a5", "A5"],
          ["square", "Square 15 cm"],
        ],
      },
      ...PRINT_FIELDS,
    ],
  },
  designs: (o) => [invitation(o)],
  file: (o) => `Invitation ${str(o.title, 60)}`,
  examples: [
    {
      name: "birthday",
      input: null,
      expect: (s) => s.includes("Asha's 30th") && s.includes("RSVP to Kabir"),
    },
    {
      name: "edge: block style, square",
      input: null,
      opts: { style: "modern", size: "square" },
      expect: (s) => s.includes('width="150mm"'),
    },
    { name: "invalid: no title", input: null, opts: { title: "" }, error: "what the event is" },
  ],
});
