import type { ToolDef } from "../../core/types";
import { colorOpt, contrast, hex, ratio } from "../_lib/color";
import { int } from "../_lib/random";

type Opt = { bg: string; ink: string; border: number; offset: number; radius: number; press: boolean };

const def: ToolDef<null, string, Opt> = {
  id: "neo-brutalism-generator",
  name: "Neo-Brutalism Generator",
  category: "Design",
  template: "generator",
  keywords: ["neo brutalism", "neubrutalism", "brutalist button", "hard shadow", "thick border", "bold ui"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Neo-brutalist CSS: a flat bright fill, a thick dark border and a hard offset shadow, with a hover lift and a press that sinks into the shadow.",
  options: {
    defaults: { bg: "#ffde59", ink: "#111111", border: 3, offset: 6, radius: 8, press: true },
    fields: [
      { key: "bg", label: "Fill", type: "color" },
      { key: "ink", label: "Border, shadow and text", type: "color" },
      { key: "border", label: "Border", type: "slider", min: 1, max: 8 },
      { key: "offset", label: "Shadow offset", type: "slider", min: 0, max: 16 },
      { key: "radius", label: "Corner radius", type: "slider", min: 0, max: 24 },
      { key: "press", label: "Hover and press motion", type: "toggle" },
    ],
  },
  async run(_, o) {
    const bg = colorOpt(o.bg, "fill color");
    const ink = colorOpt(o.ink, "ink color");
    const [b, d, r] = [int(o.border, 1, 20, 3), int(o.offset, 0, 40, 6), int(o.radius, 0, 100, 8)];
    const shadow = (n: number) => `${n}px ${n}px 0 ${hex(ink)}`;
    const cr = contrast(bg, ink);
    return [
      ...(cr < 4.5 ? [`/* Text contrast is ${ratio(cr)}; normal text needs 4.5:1. */`] : []),
      ".brutal {",
      `  background: ${hex(bg)};`,
      `  color: ${hex(ink)};`,
      `  border: ${b}px solid ${hex(ink)};`,
      `  border-radius: ${r}px;`,
      `  box-shadow: ${shadow(d)};`,
      ...(o.press === false
        ? ["}"]
        : [
            "  transition: transform 80ms ease-out, box-shadow 80ms ease-out;",
            "}",
            `.brutal:hover { transform: translate(-2px, -2px); box-shadow: ${shadow(d + 2)}; }`,
            `.brutal:active { transform: translate(${d}px, ${d}px); box-shadow: ${shadow(0)}; }`,
            "@media (prefers-reduced-motion: reduce) {",
            "  .brutal { transition: none; }",
            "}",
          ]),
    ].join("\n");
  },
  preview(out) {
    const get = (k: string) => new RegExp(`^  ${k}: (.+);$`, "m").exec(out)?.[1] ?? "";
    return [
      {
        style: {
          background: get("background"),
          color: get("color"),
          border: get("border"),
          borderRadius: get("border-radius"),
          boxShadow: get("box-shadow"),
          fontWeight: "800",
          fontSize: "20px",
          minHeight: "64px",
        },
        text: "Click me",
        backdrop: { background: "#ffffff", padding: "32px" },
      },
    ];
  },
  examples: [
    {
      name: "a yellow button",
      input: null,
      expect: (s) =>
        s.startsWith(".brutal {\n  background: #ffde59;\n  color: #111111;\n  border: 3px solid #111111;") &&
        s.includes(".brutal:active { transform: translate(6px, 6px); box-shadow: 0px 0px 0 #111111; }"),
    },
    {
      name: "edge: no motion, warns on weak contrast",
      input: null,
      opts: { bg: "#777777", ink: "#555555", press: false },
      expect: (s) => s.startsWith("/* Text contrast is") && !s.includes(":hover") && s.endsWith("}"),
    },
    { name: "invalid: bad fill", input: null, opts: { bg: "bright" }, error: "isn't a color" },
  ],
};
export default def;
