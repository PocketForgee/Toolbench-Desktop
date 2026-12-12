import type { ToolDef } from "../../core/types";
import { colorOpt, contrast, fromOklch, hex, inkOn, parseColor, ratio, toOklch } from "../_lib/color";
import { int } from "../_lib/random";

type Opt = {
  bg: string;
  text: string;
  padX: number;
  padY: number;
  radius: number;
  size: number;
  weight: string;
  shadow: boolean;
};

const def: ToolDef<null, string, Opt> = {
  id: "css-button-generator",
  name: "CSS Button Generator",
  category: "Design",
  template: "generator",
  keywords: ["css button", "button style", "hover effect", "focus ring", "button generator", "cta button"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Writes CSS for a button with hover, press, keyboard focus and disabled states. Leave the text color empty for black or white, whichever reads better; low contrast gets a warning.",
  options: {
    defaults: { bg: "#2563eb", text: "", padX: 20, padY: 12, radius: 10, size: 16, weight: "600", shadow: false },
    fields: [
      { key: "bg", label: "Background", type: "color" },
      { key: "text", label: "Text color (empty: automatic)", type: "color" },
      { key: "padX", label: "Side padding", type: "slider", min: 4, max: 48 },
      { key: "padY", label: "Top and bottom padding", type: "slider", min: 2, max: 32 },
      { key: "radius", label: "Corner radius", type: "slider", min: 0, max: 40 },
      { key: "size", label: "Text size", type: "slider", min: 12, max: 28 },
      {
        key: "weight",
        label: "Weight",
        type: "segmented",
        choices: [
          ["400", "Regular"],
          ["500", "Medium"],
          ["600", "Semibold"],
          ["700", "Bold"],
        ],
      },
      { key: "shadow", label: "Shadow", type: "toggle" },
    ],
  },
  async run(_, o) {
    const bg = colorOpt(o.bg, "background color");
    const ink = typeof o.text === "string" && o.text.trim() ? parseColor(o.text) : inkOn(bg);
    const l = toOklch(bg);
    // Hover goes darker on light buttons and lighter on dark ones, by the same perceived step.
    const hover = hex(fromOklch(l.l + (l.l > 0.5 ? -0.07 : 0.07), l.c, l.h));
    const cr = contrast(bg, ink);
    const weight = ["400", "500", "600", "700"].includes(o.weight) ? o.weight : "600";
    return [
      ...(cr < 4.5 ? [`/* Text contrast is ${ratio(cr)}; normal text needs 4.5:1. */`] : []),
      ".btn {",
      "  display: inline-flex;",
      "  align-items: center;",
      "  justify-content: center;",
      "  min-height: 44px;",
      `  padding: ${int(o.padY, 0, 100, 12)}px ${int(o.padX, 0, 200, 20)}px;`,
      `  background: ${hex(bg)};`,
      `  color: ${hex(ink)};`,
      "  font-family: inherit;",
      `  font-size: ${int(o.size, 8, 72, 16)}px;`,
      `  font-weight: ${weight};`,
      "  line-height: 1.2;",
      "  border: none;",
      `  border-radius: ${int(o.radius, 0, 200, 10)}px;`,
      ...(o.shadow === true ? ["  box-shadow: 0 1px 2px rgb(0 0 0 / 0.12), 0 4px 12px rgb(0 0 0 / 0.12);"] : []),
      "  cursor: pointer;",
      "  transition: background-color 120ms ease-out, transform 80ms ease-out;",
      "}",
      `.btn:hover { background: ${hover}; }`,
      ".btn:active { transform: translateY(1px); }",
      `.btn:focus-visible { outline: 2px solid ${hex(bg)}; outline-offset: 2px; }`,
      ".btn:disabled { opacity: 0.5; cursor: not-allowed; }",
    ].join("\n");
  },
  preview(out) {
    const get = (k: string) => new RegExp(`^  ${k}: (.+);$`, "m").exec(out)?.[1] ?? "";
    return [
      {
        style: {
          background: get("background"),
          color: get("color"),
          padding: get("padding"),
          borderRadius: get("border-radius"),
          boxShadow: get("box-shadow"),
          fontSize: get("font-size"),
          fontWeight: get("font-weight"),
          minHeight: "44px",
        },
        text: "Save changes",
        backdrop: { background: "#ffffff", padding: "32px" },
      },
    ];
  },
  examples: [
    {
      name: "a blue button with automatic white text",
      input: null,
      expect: (s) =>
        s.startsWith(".btn {") &&
        s.includes("  color: #ffffff;") &&
        s.includes("  padding: 12px 20px;") &&
        s.includes(".btn:hover { background: #"),
    },
    {
      name: "edge: low-contrast text gets a warning",
      input: null,
      opts: { bg: "#fde68a", text: "#ffffff" },
      expect: (s) => s.startsWith("/* Text contrast is 1.") && s.includes("  color: #ffffff;"),
    },
    {
      name: "edge: light buttons darken on hover",
      input: null,
      opts: { bg: "#e5e7eb" },
      expect: (s) => {
        const h = /:hover \{ background: (#\w+)/.exec(s)![1]!;
        return toOklch(parseColor(h)).l < toOklch(parseColor("#e5e7eb")).l;
      },
    },
    { name: "invalid: bad text color", input: null, opts: { text: "dark" }, error: "isn't a color" },
  ],
};
export default def;
