import { ToolError, type ToolDef } from "../../core/types";
import { num } from "../_lib/calc";
import { esc } from "../_lib/doc";

type Opt = {
  mode: string;
  envelope: string;
  sheet: string;
  from: string;
  to: string;
  repeat: boolean;
  skip: number;
  stamp: boolean;
};

/** Envelopes, landscape, mm (ISO 269; US #10 is 4 1/8 × 9 1/2 in). */
const ENVELOPES: Record<string, [string, number, number]> = {
  dl: ["DL (220 × 110 mm)", 220, 110],
  c5: ["C5 (229 × 162 mm)", 229, 162],
  c6: ["C6 (162 × 114 mm)", 162, 114],
  c4: ["C4 (324 × 229 mm)", 324, 229],
  us10: ["US #10 (9.5 × 4.125 in)", 241.3, 104.775],
};
/** Label sheets: page w, h; columns, rows; label w, h; left, top margins; pitch x, y (makers' templates, mm). */
const SHEETS: Record<
  string,
  {
    name: string;
    page: [number, number];
    grid: [number, number];
    size: [number, number];
    at: [number, number];
    pitch: [number, number];
  }
> = {
  l7160: {
    name: "A4, 21 a sheet (63.5 × 38.1 mm, L7160)",
    page: [210, 297],
    grid: [3, 7],
    size: [63.5, 38.1],
    at: [7.25, 15.15],
    pitch: [66, 38.1],
  },
  l7163: {
    name: "A4, 14 a sheet (99.1 × 38.1 mm, L7163)",
    page: [210, 297],
    grid: [2, 7],
    size: [99.1, 38.1],
    at: [4.65, 15.15],
    pitch: [101.6, 38.1],
  },
  "5160": {
    name: "Letter, 30 a sheet (2⅝ × 1 in, 5160)",
    page: [215.9, 279.4],
    grid: [3, 10],
    size: [66.675, 25.4],
    at: [4.7625, 12.7],
    pitch: [69.85, 25.4],
  },
  "5163": {
    name: "Letter, 10 a sheet (4 × 2 in, 5163)",
    page: [215.9, 279.4],
    grid: [2, 5],
    size: [101.6, 50.8],
    at: [3.96875, 12.7],
    pitch: [106.3625, 50.8],
  },
};

const block = (s: string) =>
  s
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 7);
/** Text lines at (x, y) in mm, cut to fit a width at a font size. */
const text = (lines: string[], x: number, y: number, size: number, width: number, bold = true) => {
  const max = Math.max(4, Math.floor(width / (size * 0.56)));
  return lines
    .map(
      (l, i) =>
        `<text x="${+x.toFixed(2)}" y="${(y + size * (1 + i * 1.25)).toFixed(2)}" font-size="${size}" font-weight="${bold && i === 0 ? 700 : 400}" fill="#000">${esc(l.length > max ? l.slice(0, max - 1) + "…" : l)}</text>`,
    )
    .join("");
};
const svg = (w: number, h: number, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}" font-family="Nunito, Segoe UI, Roboto, sans-serif"><rect width="${w}" height="${h}" fill="#fff"/>${body}</svg>`;

// Envelope: return address top left, recipient from the middle; label sheets laid out on the makers' published
// grids, so printing at 100% scale lines up. Check: an L7160 sheet repeating one address holds 21 labels.
const def: ToolDef<null, string, Opt> = {
  id: "envelope-and-address-label-printer",
  name: "Envelope & Address Label Printer",
  category: "Business",
  template: "generator",
  image: { name: "address-print", scale: 3 },
  keywords: ["envelope printer", "address labels", "mailing labels", "avery 5160", "l7160 labels", "print envelope"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Print addresses on an envelope (DL, C5, C6, C4, US #10) or on a sheet of labels (A4 21 or 14 a sheet, US Letter 30 or 10), true to size. Print at 100% scale.",
  options: {
    defaults: {
      mode: "envelope",
      envelope: "dl",
      sheet: "l7160",
      from: "Acme Tools Pvt Ltd\n12 MG Road\nPune 411001",
      to: "Diya Mehta\nFlat 3B, Sea View\nBandra West\nMumbai 400050\n\nRao Traders\n4 Park Street\nKolkata 700016",
      repeat: false,
      skip: 0,
      stamp: true,
    },
    fields: [
      {
        key: "mode",
        label: "Print on",
        type: "segmented",
        choices: [
          ["envelope", "Envelope"],
          ["labels", "Label sheet"],
        ],
      },
      {
        key: "envelope",
        label: "Envelope",
        type: "select",
        choices: Object.entries(ENVELOPES).map(([k, v]) => [k, v[0]]),
        when: (o) => o.mode !== "labels",
      },
      {
        key: "sheet",
        label: "Label sheet",
        type: "select",
        choices: Object.entries(SHEETS).map(([k, v]) => [k, v.name]),
        when: (o) => o.mode === "labels",
      },
      {
        key: "from",
        label: "Return address (blank to leave off)",
        type: "text",
        multiline: true,
        when: (o) => o.mode !== "labels",
      },
      { key: "to", label: "Addresses, a blank line between each", type: "text", multiline: true },
      {
        key: "repeat",
        label: "Fill the sheet with the first address",
        type: "toggle",
        when: (o) => o.mode === "labels",
      },
      {
        key: "skip",
        label: "Labels already used on the sheet",
        type: "number",
        min: 0,
        max: 29,
        step: 1,
        when: (o) => o.mode === "labels",
      },
      { key: "stamp", label: "Show where the stamp goes", type: "toggle", when: (o) => o.mode !== "labels" },
    ],
  },
  async run(_, o) {
    const addresses = String(o.to ?? "")
      .split(/\n\s*\n/)
      .map(block)
      .filter((b) => b.length);
    if (!addresses.length) throw new ToolError("Add an address.");
    if (o.mode === "labels") {
      const s = Object.hasOwn(SHEETS, o.sheet) ? SHEETS[o.sheet] : undefined;
      if (!s) throw new ToolError("Pick a label sheet.");
      const total = s.grid[0] * s.grid[1];
      const skip = num(o.skip, "Used labels", 0, 29);
      if (skip >= total) throw new ToolError(`This sheet has ${total} labels.`);
      const fill = o.repeat === true ? Array.from({ length: total - skip }, () => addresses[0]!) : addresses;
      if (fill.length > total - skip)
        throw new ToolError(`${fill.length} addresses won't fit: ${total - skip} labels are free on this sheet.`);
      const [lw, lh] = s.size;
      const parts: string[] = [];
      fill.forEach((a, i) => {
        const n = i + skip;
        const x = s.at[0] + (n % s.grid[0]) * s.pitch[0];
        const y = s.at[1] + Math.floor(n / s.grid[0]) * s.pitch[1];
        const size = Math.min(4.2, (lh - 5) / (a.length * 1.25));
        const top = y + (lh - size * (1 + (a.length - 1) * 1.25)) / 2 - size * 0.2;
        parts.push(`<g class="label">${text(a, x + 4, top, +size.toFixed(2), lw - 8)}</g>`);
      });
      return svg(s.page[0], s.page[1], parts.join(""));
    }
    const e = Object.hasOwn(ENVELOPES, o.envelope) ? ENVELOPES[o.envelope] : undefined;
    if (!e) throw new ToolError("Pick an envelope.");
    if (addresses.length > 1)
      throw new ToolError("An envelope takes one address: leave a single block, or print a label sheet.");
    const [, w, h] = e;
    const from = block(String(o.from ?? ""));
    const big = Math.min(6, h / 22);
    const body = [
      from.length ? text(from, 12, 10, +(big * 0.62).toFixed(2), w / 2 - 12) : "",
      o.stamp === true
        ? `<rect x="${w - 12 - 24}" y="10" width="24" height="28" fill="none" stroke="#999" stroke-width=".3" stroke-dasharray="1.5 1"/><text x="${w - 24}" y="26" font-size="3" text-anchor="middle" fill="#999">Stamp</text>`
        : "",
      text(addresses[0]!, w * 0.42, h * 0.45, +big.toFixed(2), w * 0.55),
    ].join("");
    return svg(w, h, body);
  },
  examples: [
    {
      name: "DL envelope",
      input: null,
      opts: { to: "Diya Mehta\nMumbai 400050" },
      expect: (s) =>
        s.includes('width="220mm"') &&
        s.includes("Diya Mehta") &&
        s.includes("Acme Tools Pvt Ltd") &&
        s.includes("Stamp"),
    },
    {
      name: "a full L7160 sheet of one address",
      input: null,
      opts: { mode: "labels", repeat: true },
      expect: (s) => (s.match(/class="label"/g) ?? []).length === 21 && s.includes('width="210mm"'),
    },
    {
      name: "edge: Letter 5160, skipping 2 used labels",
      input: null,
      opts: { mode: "labels", sheet: "5160", skip: 2 },
      expect: (s) => (s.match(/class="label"/g) ?? []).length === 2 && s.includes('x="148.46"'),
    },
    { name: "invalid: two addresses on one envelope", input: null, error: "one address" },
  ],
};
export default def;
