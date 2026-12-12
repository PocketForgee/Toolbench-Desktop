import type { PreviewBox, ToolDef } from "../../core/types";
import { colorOpt, hex } from "../_lib/color";
import { svgSrc } from "../_lib/svg";

type Opt = { set: "lucide" | "tabler"; stroke: string; color: string };
type Icon = [name: string, tags: string, inner: string];

const sets: Partial<Record<Opt["set"], Promise<Icon[]>>> = {};
const load = (s: Opt["set"]) =>
  (sets[s] ??= (s === "tabler" ? import("../../data/tabler.json") : import("../../data/lucide.json")).then(
    (m) => m.default as Icon[],
  ));

const SHOWN = 96;
const svg = (inner: string, o: Opt, color = "currentColor") =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="${o.stroke}" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;

let shown: Icon[] = [];

const def: ToolDef<string, string, Opt> = {
  id: "icon-library-browser-lucide-tabler-copy-svg",
  name: "Icon Library Browser (Lucide/Tabler, copy SVG)",
  category: "Design",
  template: "text",
  keywords: ["icons", "svg icons", "lucide icons", "tabler icons", "icon search", "copy svg icon", "free icons"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Search 2,184 Lucide and 5,561 Tabler icons by name or meaning (home, trash, download) and tap one to copy its SVG. Both sets are free for any project (ISC and MIT licences).",
  options: {
    defaults: { set: "lucide", stroke: "2", color: "currentColor" },
    fields: [
      {
        key: "set",
        label: "Set",
        type: "segmented",
        choices: [
          ["lucide", "Lucide"],
          ["tabler", "Tabler"],
        ],
      },
      {
        key: "stroke",
        label: "Line width",
        type: "chips",
        choices: [
          ["1", "1"],
          ["1.5", "1.5"],
          ["2", "2"],
          ["2.5", "2.5"],
        ],
      },
      { key: "color", label: "Color in the SVG (currentColor follows the text)", type: "text" },
    ],
  },
  async run(q, o) {
    const set = o.set === "tabler" ? "tabler" : "lucide";
    const all = await load(set);
    const words = q.toLocaleLowerCase().split(/\s+/).filter(Boolean);
    const hits = words.length
      ? all
          .map((ic) => {
            const name = ic[0];
            const score = words.every((w) => name.includes(w))
              ? name === words.join("-")
                ? 0
                : 1
              : words.every((w) => name.includes(w) || ic[1].includes(w))
                ? 2
                : 9;
            return [ic, score] as const;
          })
          .filter(([, s]) => s < 9)
          .sort((a, b) => a[1] - b[1] || a[0][0].length - b[0][0].length || a[0][0].localeCompare(b[0][0]))
          .map(([ic]) => ic)
      : all;
    shown = hits.slice(0, SHOWN);
    if (!hits.length) return `No ${set} icons match "${q.trim()}".`;
    return `${hits.length.toLocaleString("en")} icon${hits.length === 1 ? "" : "s"}${hits.length > SHOWN ? `, first ${SHOWN} shown` : ""}. Tap one to copy its SVG.\n${shown.map((i) => i[0]).join(", ")}`;
  },
  preview(_, o): PreviewBox[] {
    const opt: Opt = {
      set: o.set,
      stroke: ["1", "1.5", "2", "2.5"].includes(String(o.stroke)) ? o.stroke : "2",
      color: o.color,
    };
    let color = "currentColor";
    try {
      if (typeof o.color === "string" && o.color.trim() && o.color.trim().toLowerCase() !== "currentcolor")
        color = hex({ ...colorOpt(o.color), a: 1 });
    } catch {
      /* keep currentColor */
    }
    return shown.map(([name, , inner]) => ({
      src: svgSrc(svg(inner, opt, color === "currentColor" ? "#2b2838" : color)),
      label: name,
      copy: svg(inner, opt, color),
      style: { minHeight: "48px", padding: "8px", backgroundColor: "#fff" },
    }));
  },
  examples: [
    {
      name: "search house",
      input: "house",
      expect: (s) => /^\d+ icons?\. Tap one/.test(s) && s.split("\n")[1]!.split(", ")[0] === "house",
    },
    { name: "edge: by meaning", input: "delete", opts: { set: "tabler" }, expect: (s) => /\btrash\b/.test(s) },
    { name: "edge: nothing", input: "qqzzxx", expect: 'No lucide icons match "qqzzxx".' },
    {
      name: "edge: empty search lists the set",
      input: "",
      expect: (s) => s.startsWith("2,184 icons, first 96 shown."),
    },
  ],
};
export default def;
