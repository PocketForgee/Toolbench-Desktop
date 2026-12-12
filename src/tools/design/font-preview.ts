import { ToolError, type PreviewBox, type ToolDef } from "../../core/types";
import { int } from "../_lib/random";

type Opt = { text: string; size: number; weight: string; families: string };

const DEFAULT_FAMILIES = [
  "Inter",
  "Caveat",
  "system-ui",
  "serif",
  "sans-serif",
  "monospace",
  "cursive",
  "Roboto",
  "Noto Serif",
  "Segoe UI",
  "Arial",
  "Georgia",
  "Times New Roman",
  "Verdana",
  "Consolas",
  "Courier New",
].join("\n");

const GENERIC = new Set([
  "serif",
  "sans-serif",
  "monospace",
  "cursive",
  "fantasy",
  "system-ui",
  "ui-serif",
  "ui-sans-serif",
  "ui-monospace",
  "ui-rounded",
  "math",
  "emoji",
]);
const families = (o: Opt) =>
  (typeof o.families === "string" ? o.families : "")
    .split(/[\n,]+/)
    .map((f) => f.trim().replace(/^["']|["']$/g, ""))
    .filter(Boolean);
const stack = (f: string) => (GENERIC.has(f) ? f : `"${f.replace(/"/g, "")}", sans-serif`);

const def: ToolDef<null, string, Opt> = {
  id: "font-preview",
  name: "Font Preview",
  category: "Design",
  template: "generator",
  keywords: ["font preview", "test fonts", "compare fonts", "font tester", "type tester", "installed fonts"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Your own words in many fonts side by side, at any size and weight. It uses the fonts on this device; one that isn't installed falls back to a plain sans-serif, so compare it with the sans-serif row.",
  options: {
    defaults: {
      text: "The quick brown fox jumps over the lazy dog 0123456789",
      size: 24,
      weight: "400",
      families: DEFAULT_FAMILIES,
    },
    fields: [
      { key: "text", label: "Sample text", type: "text" },
      { key: "size", label: "Size", type: "slider", min: 10, max: 72 },
      {
        key: "weight",
        label: "Weight",
        type: "chips",
        choices: [
          ["300", "Light"],
          ["400", "Regular"],
          ["600", "Semibold"],
          ["700", "Bold"],
        ],
      },
      { key: "families", label: "Fonts (one per line)", type: "text", multiline: true },
    ],
  },
  async run(_, o) {
    const list = families(o);
    if (!list.length) throw new ToolError("List at least one font name.");
    if (list.length > 60) throw new ToolError("Compare up to 60 fonts at a time.");
    return list.map((f) => `font-family: ${stack(f)};`).join("\n");
  },
  preview(_, o): PreviewBox[] {
    const size = int(o.size, 10, 72, 24);
    const weight = ["300", "400", "600", "700"].includes(String(o.weight)) ? String(o.weight) : "400";
    const text = typeof o.text === "string" && o.text.trim() ? o.text : "The quick brown fox";
    return families(o)
      .slice(0, 60)
      .map((f) => ({
        style: {
          fontFamily: stack(f),
          fontSize: `${size}px`,
          fontWeight: weight,
          lineHeight: "1.3",
          flexBasis: "100%",
          textAlign: "left",
          placeItems: "center start",
          minHeight: "0",
          padding: "4px 0",
        },
        text,
        label: f,
      }));
  },
  examples: [
    {
      name: "the default set",
      input: null,
      expect: (s) =>
        s.startsWith('font-family: "Inter", sans-serif;\nfont-family: "Caveat", sans-serif;\nfont-family: system-ui;'),
    },
    {
      name: "edge: quotes and commas",
      input: null,
      opts: { families: "'Fira Code', monospace" },
      expect: 'font-family: "Fira Code", sans-serif;\nfont-family: monospace;',
    },
    { name: "invalid: no fonts", input: null, opts: { families: " \n " }, error: "at least one font" },
  ],
};
export default def;
