import type { PreviewBox, ToolDef } from "../../core/types";
import { randomIndex } from "../_lib/random";

type Mood = "all" | "editorial" | "modern" | "friendly" | "technical" | "elegant";
type Opt = { mood: Mood; pick: string };

// [heading, its fallback, body, its fallback, mood, why]. All on Google Fonts under the SIL Open Font License.
const PAIRS: [string, string, string, string, Exclude<Mood, "all">, string][] = [
  [
    "Playfair Display",
    "serif",
    "Source Sans 3",
    "sans-serif",
    "editorial",
    "High-contrast display serif over a calm, open sans.",
  ],
  [
    "Merriweather",
    "serif",
    "Open Sans",
    "sans-serif",
    "editorial",
    "Sturdy screen serif with a neutral sans; reads well small.",
  ],
  ["Lora", "serif", "Inter", "sans-serif", "editorial", "Brushed serif warmth over a precise UI sans."],
  ["Fraunces", "serif", "Work Sans", "sans-serif", "editorial", "Soft, quirky old-style serif with a plain grotesk."],
  [
    "Libre Baskerville",
    "serif",
    "Source Sans 3",
    "sans-serif",
    "elegant",
    "Classic book serif with a clean humanist sans.",
  ],
  [
    "Cormorant Garamond",
    "serif",
    "Proza Libre",
    "sans-serif",
    "elegant",
    "Light Garamond display over a lively humanist body.",
  ],
  ["DM Serif Display", "serif", "DM Sans", "sans-serif", "elegant", "One family's serif and sans: built to match."],
  ["Bodoni Moda", "serif", "Montserrat", "sans-serif", "elegant", "Fashion-style Didone with a geometric sans."],
  ["Montserrat", "sans-serif", "Merriweather", "serif", "modern", "Geometric headings, serif body for long reading."],
  ["Inter", "sans-serif", "Inter", "sans-serif", "modern", "One workhorse family, hierarchy from weight and size."],
  [
    "Space Grotesk",
    "sans-serif",
    "Inter",
    "sans-serif",
    "modern",
    "Characterful grotesk headings over a neutral body.",
  ],
  [
    "Sora",
    "sans-serif",
    "Noto Sans",
    "sans-serif",
    "modern",
    "Wide geometric display with a sans that covers many scripts.",
  ],
  ["Manrope", "sans-serif", "Lora", "serif", "modern", "Rounded modern sans paired with a warm serif body."],
  [
    "Nunito",
    "sans-serif",
    "Nunito Sans",
    "sans-serif",
    "friendly",
    "Rounded terminals for headings, the plain sibling for text.",
  ],
  ["Poppins", "sans-serif", "Lato", "sans-serif", "friendly", "Round geometric headings with a warm, even body."],
  [
    "Baloo 2",
    "sans-serif",
    "Hind",
    "sans-serif",
    "friendly",
    "Bubbly headings and a body face with Devanagari support.",
  ],
  ["Quicksand", "sans-serif", "Mulish", "sans-serif", "friendly", "Light rounded display over a minimal sans."],
  ["Caveat", "cursive", "Nunito", "sans-serif", "friendly", "Handwritten accents with a soft, legible body."],
  [
    "IBM Plex Sans",
    "sans-serif",
    "IBM Plex Mono",
    "monospace",
    "technical",
    "A family built for code and documentation.",
  ],
  ["JetBrains Mono", "monospace", "Inter", "sans-serif", "technical", "Code-flavoured headings over a clean UI body."],
  ["Roboto Slab", "serif", "Roboto", "sans-serif", "technical", "Engineered slab and sans from one superfamily."],
  ["Archivo", "sans-serif", "Roboto Mono", "monospace", "technical", "Grotesk headings with monospaced detail text."],
];

const stack = (f: string, fb: string) => `"${f}", ${fb}`;

const def: ToolDef<null, string, Opt> = {
  id: "font-pairing",
  name: "Font Pairing",
  category: "Design",
  template: "generator",
  keywords: [
    "font pairing",
    "font combinations",
    "google fonts pairs",
    "heading and body font",
    "typography pairs",
    "font ideas",
  ],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Tried-and-tested heading and body font pairs from Google Fonts, all free under the Open Font License, with the CSS to use them. Tap Again for another. The preview shows the real fonts only if they're installed on this device.",
  options: {
    defaults: { mood: "all", pick: "" },
    fields: [
      {
        key: "mood",
        label: "Mood",
        type: "chips",
        choices: [
          ["all", "Any"],
          ["editorial", "Editorial"],
          ["elegant", "Elegant"],
          ["modern", "Modern"],
          ["friendly", "Friendly"],
          ["technical", "Technical"],
        ],
      },
      { key: "pick", label: "Or name a heading font", type: "text", placeholder: "Playfair Display" },
    ],
  },
  async run(_, o) {
    const want = typeof o.pick === "string" ? o.pick.trim().toLocaleLowerCase() : "";
    let list = PAIRS.filter((p) => o.mood === "all" || !PAIRS.some((q) => q[4] === o.mood) || p[4] === o.mood);
    if (want) {
      const named = PAIRS.filter(
        (p) => p[0].toLocaleLowerCase().includes(want) || p[2].toLocaleLowerCase().includes(want),
      );
      if (named.length) list = named;
    }
    const [h, hf, b, bf, mood, why] = list[randomIndex(list.length)]!;
    const fams = [...new Set([h, b])].map((f) => `family=${f.replace(/ /g, "+")}:wght@400;700`).join("&");
    return [
      `Heading: ${h}`,
      `Body: ${b}`,
      `Mood: ${mood}. ${why}`,
      "",
      `<link href="https://fonts.googleapis.com/css2?${fams}&display=swap" rel="stylesheet">`,
      "",
      `h1, h2, h3 { font-family: ${stack(h, hf)}; }`,
      `body { font-family: ${stack(b, bf)}; }`,
    ].join("\n");
  },
  preview(out): PreviewBox[] {
    const h = /^Heading: (.+)$/m.exec(out)?.[1] ?? "";
    const b = /^Body: (.+)$/m.exec(out)?.[1] ?? "";
    const css = (name: string) =>
      /font-family: (.+?);/.exec(out.split("\n").find((l) => l.includes(`"${name}"`)) ?? "")?.[1] ?? "sans-serif";
    return [
      {
        style: { fontFamily: css(h), fontSize: "28px", fontWeight: "700", lineHeight: "1.2" },
        text: "The quiet harbour at dawn",
        label: h,
      },
      {
        style: { fontFamily: css(b), fontSize: "16px", lineHeight: "1.5" },
        text: "Fishing boats come back before the market opens, and the first tea stalls light their stoves along the wall.",
        label: b,
      },
    ];
  },
  examples: [
    {
      name: "a pair with its CSS",
      input: null,
      expect: (s) =>
        /^Heading: .+\nBody: .+\nMood: \w+\. /.test(s) &&
        s.includes("fonts.googleapis.com/css2?family=") &&
        s.includes("body { font-family:"),
    },
    {
      name: "edge: a named heading font",
      input: null,
      opts: { pick: "playfair" },
      expect: (s) =>
        s.startsWith("Heading: Playfair Display\nBody: Source Sans 3") &&
        s.includes("family=Playfair+Display:wght@400;700&family=Source+Sans+3"),
    },
    {
      name: "edge: one family is linked once",
      input: null,
      opts: { pick: "Inter", mood: "modern" },
      expect: (s) => !s.includes("Heading: Inter") || (s.match(/family=Inter/g) ?? []).length === 1,
    },
  ],
};
export default def;
