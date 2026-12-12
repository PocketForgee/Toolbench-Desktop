import caveatUrl from "../../design/fonts/caveat-latin-600-normal.woff2?url";
import { ToolError, type ToolDef } from "../../core/types";
import { num } from "../_lib/calc";

type Opt = { text: string; paper: string; ink: string; size: number; mess: number };

const W = 794; // A4 at 96 px per inch
const H = 1123;
const LEFT = 84;
const RIGHT = 48;
const TOP = 112;

/** Caveat's advance widths, roughly, as a share of the font size: enough to wrap lines in the right places. */
const width = (ch: string) =>
  ch === " "
    ? 0.22
    : /[il.,'!|:;`]/.test(ch)
      ? 0.2
      : /[mwMW]/.test(ch)
        ? 0.58
        : /[A-Z]/.test(ch)
          ? 0.48
          : /[fjrt]/.test(ch)
            ? 0.3
            : 0.4;
const measure = (w: string, size: number) => [...w].reduce((a, c) => a + width(c), 0) * size;

/** Words placed on lines: each paragraph wraps to the page width; long words are cut. */
export function wrap(text: string, size: number, maxW: number) {
  const lines: string[][] = [];
  for (const para of text.split("\n")) {
    let line: string[] = [];
    let x = 0;
    for (let w of para.split(/\s+/).filter(Boolean)) {
      while (measure(w, size) > maxW) {
        let cut = w.length;
        while (cut > 1 && measure(w.slice(0, cut), size) > maxW) cut--;
        if (line.length) lines.push(line);
        lines.push([w.slice(0, cut)]);
        line = [];
        x = 0;
        w = w.slice(cut);
      }
      const ww = measure(w, size);
      if (line.length && x + ww > maxW) {
        lines.push(line);
        line = [];
        x = 0;
      }
      line.push(w);
      x += ww + width(" ") * size;
    }
    lines.push(line);
  }
  return lines;
}

let font: Promise<string> | null = null;
/** The Caveat font as a data URL, because a picture can't use the app's fonts once it is saved. */
function fontData(): Promise<string> {
  font ??= fetch(caveatUrl)
    .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error("font"))))
    .then((b) => {
      const u8 = new Uint8Array(b);
      let s = "";
      for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000));
      return `data:font/woff2;base64,${btoa(s)}`;
    })
    .catch(() => {
      font = null;
      return "";
    });
  return font;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// Each word gets a small, repeatable wobble (seeded by its position) so the page looks written, not typeset.
const def: ToolDef<null, string, Opt> = {
  id: "text-to-handwriting",
  name: "Text to Handwriting",
  category: "Student",
  template: "generator",
  image: { name: "handwriting", scale: 2 },
  keywords: [
    "text to handwriting",
    "handwritten notes",
    "handwriting generator",
    "assignment handwriting",
    "handwritten text image",
    "notebook page",
  ],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Turn typed text into a handwritten-looking A4 page on lined, squared or plain paper, in blue, black or any ink, with as much wobble as you like. Long text runs onto more pages. Saves as PNG or SVG.",
  options: {
    defaults: {
      text: "Photosynthesis\n\nPlants use sunlight, water and carbon dioxide to make glucose and oxygen. It happens in the chloroplasts, mostly in the leaves.",
      paper: "lined",
      ink: "#1f3a93",
      size: 28,
      mess: 4,
    },
    fields: [
      { key: "text", label: "Text", type: "text", multiline: true },
      {
        key: "paper",
        label: "Paper",
        type: "segmented",
        choices: [
          ["lined", "Lined"],
          ["grid", "Squared"],
          ["plain", "Plain"],
        ],
      },
      { key: "ink", label: "Ink", type: "color" },
      { key: "size", label: "Writing size", type: "number", min: 16, max: 48, step: 1, unit: "px" },
      { key: "mess", label: "Wobble (0 is neat)", type: "number", min: 0, max: 10, step: 1 },
    ],
  },
  async run(_, o) {
    const text = String(o.text ?? "")
      .replace(/\r/g, "")
      // Control characters (other than line breaks and tabs) aren't allowed in SVG text.
      .replace(/\p{Cc}/gu, (c) => (c === "\n" || c === "\t" ? c : ""))
      .trimEnd();
    if (!text.trim()) throw new ToolError("Type some text.");
    if (text.length > 20000) throw new ToolError("Up to 20,000 characters at a time.");
    if (!["lined", "grid", "plain"].includes(o.paper)) throw new ToolError("Pick the paper.");
    const ink = String(o.ink ?? "").trim();
    if (!/^#[0-9a-f]{3,8}$|^[a-z]{3,20}$/i.test(ink))
      throw new ToolError("Write the ink as a colour like #1f3a93 or black.");
    const size = num(o.size, "Writing size", 16, 48);
    const mess = num(o.mess, "Wobble", 0, 10);
    const lh = Math.round(size * 1.4);
    const lines = wrap(text, size, W - LEFT - RIGHT);
    const per = Math.max(1, Math.floor((H - TOP - 56) / lh));
    const pages = Math.ceil(lines.length / per);
    if (pages > 10)
      throw new ToolError(`That fills ${pages} pages; the limit is 10. Shorten the text or make the writing smaller.`);

    let seed = 7;
    const r = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646 - 0.5;
    const out: string[] = [];
    for (let p = 0; p < pages; p++) {
      const y0 = p * (H + 24);
      out.push(`<rect y="${y0}" width="${W}" height="${H}" fill="#fffef9"/>`);
      if (o.paper === "lined") {
        for (let y = TOP + 3; y < H - 40; y += lh)
          out.push(`<line x1="0" x2="${W}" y1="${y0 + y}" y2="${y0 + y}" stroke="#b9cbe6" stroke-width="1"/>`);
        out.push(
          `<line x1="${LEFT - 16}" x2="${LEFT - 16}" y1="${y0}" y2="${y0 + H}" stroke="#e7a1a1" stroke-width="1.5"/>`,
        );
      } else if (o.paper === "grid") {
        const g = Math.round(lh / 2);
        const path: string[] = [];
        for (let x = 0; x <= W; x += g) path.push(`M${x} ${y0}V${y0 + H}`);
        for (let y = TOP + 3 - Math.floor((TOP + 3) / g) * g; y <= H; y += g) path.push(`M0 ${y0 + y}H${W}`);
        out.push(`<path d="${path.join("")}" stroke="#d3dceb" stroke-width="0.8" fill="none"/>`);
      }
      lines.slice(p * per, (p + 1) * per).forEach((words, li) => {
        const base = y0 + TOP + li * lh;
        let x = LEFT + r() * mess * 1.5;
        for (const w of words) {
          const dy = r() * mess * 0.5;
          const rot = r() * mess * 0.35;
          out.push(
            `<text x="${x.toFixed(1)}" y="${(base + dy).toFixed(1)}" transform="rotate(${rot.toFixed(2)} ${x.toFixed(1)} ${base.toFixed(1)})">${esc(w)}</text>`,
          );
          x += measure(w, size) + width(" ") * size * (1 + r() * mess * 0.08);
        }
      });
    }
    const h = pages * H + (pages - 1) * 24;
    const data = await fontData();
    const face = data ? `<style>@font-face{font-family:Hand;src:url(${data}) format("woff2")}</style>` : "";
    return (
      `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${h}" viewBox="0 0 ${W} ${h}">${face}` +
      `<rect width="100%" height="100%" fill="#ddd"/>` +
      `<g font-family="Hand, Caveat, 'Segoe Print', 'Comic Sans MS', cursive" font-weight="600" font-size="${size}" fill="${ink}">${out.join("")}</g></svg>`
    );
  },
  examples: [
    {
      name: "a short note on lined paper",
      input: null,
      expect: (s) =>
        (s.match(/<text /g) ?? []).length === 22 &&
        s.includes(">Photosynthesis</text>") &&
        s.includes('stroke="#e7a1a1"') &&
        s.includes('fill="#1f3a93"'),
    },
    {
      name: "long text runs onto a second page",
      input: null,
      opts: { text: "word ".repeat(400), paper: "plain" },
      expect: (s) => s.includes('height="2270"') && !s.includes("<line"),
    },
    {
      name: "edge: text is escaped",
      input: null,
      opts: { text: "a < b & c" },
      expect: (s) => s.includes(">&lt;</text>") && s.includes(">&amp;</text>"),
    },
    {
      name: "edge: neat writing has no wobble",
      input: null,
      opts: { text: "hello", mess: 0 },
      expect: (s) => s.includes("rotate(0.00 84.0"),
    },
    { name: "invalid: empty", input: null, opts: { text: "  " }, error: "Type some text" },
  ],
};
export default def;
