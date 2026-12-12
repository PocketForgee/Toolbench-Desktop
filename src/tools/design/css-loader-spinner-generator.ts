import type { ToolDef } from "../../core/types";
import { colorOpt, hex, rgbText } from "../_lib/color";
import { int } from "../_lib/random";

type Opt = { kind: "ring" | "dots" | "bars" | "pulse"; color: string; size: number; speed: number };

const def: ToolDef<null, string, Opt> = {
  id: "css-loader-spinner-generator",
  name: "CSS Loader / Spinner Generator",
  category: "Design",
  template: "generator",
  keywords: ["css spinner", "loading animation", "css loader", "loading dots", "spinner css", "progress indicator"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "HTML and CSS for a loading indicator (ring, bouncing dots, bars or pulse) that screen readers announce as Loading, and that slows down for people who ask for less motion.",
  options: {
    defaults: { kind: "ring", color: "#3b82f6", size: 40, speed: 800 },
    fields: [
      {
        key: "kind",
        label: "Style",
        type: "segmented",
        choices: [
          ["ring", "Ring"],
          ["dots", "Dots"],
          ["bars", "Bars"],
          ["pulse", "Pulse"],
        ],
      },
      { key: "color", label: "Color", type: "color" },
      { key: "size", label: "Size", type: "slider", min: 16, max: 128, step: 4 },
      { key: "speed", label: "One cycle", type: "slider", min: 300, max: 3000, step: 100, ends: ["Fast", "Slow"] },
    ],
  },
  async run(_, o) {
    const c = colorOpt(o.color);
    const col = hex(c);
    const size = int(o.size, 8, 512, 40);
    const ms = int(o.speed, 100, 10000, 800);
    const kind = ["dots", "bars", "pulse"].includes(o.kind) ? o.kind : "ring";
    const kids = kind === "dots" ? 3 : kind === "bars" ? 4 : 0;
    const html = `<div class="loader" role="status" aria-label="Loading">${"<span></span>".repeat(kids)}</div>`;
    const stagger = (n: number) =>
      Array.from(
        { length: n },
        (_, i) => `.loader span:nth-child(${i + 1}) { animation-delay: ${Math.round((-ms * (n - i)) / (n + 1))}ms; }`,
      );
    const css: string[] =
      kind === "ring"
        ? [
            ".loader {",
            `  width: ${size}px;`,
            "  aspect-ratio: 1;",
            `  border: ${Math.max(2, Math.round(size / 10))}px solid ${rgbText({ ...c, a: 0.2 })};`,
            `  border-top-color: ${col};`,
            "  border-radius: 50%;",
            `  animation: loader ${ms}ms linear infinite;`,
            "}",
            "@keyframes loader { to { transform: rotate(360deg); } }",
          ]
        : kind === "pulse"
          ? [
              ".loader {",
              `  width: ${size}px;`,
              "  aspect-ratio: 1;",
              `  background: ${col};`,
              "  border-radius: 50%;",
              `  animation: loader ${ms}ms ease-out infinite;`,
              "}",
              "@keyframes loader {",
              "  from { transform: scale(0.2); opacity: 1; }",
              "  to { transform: scale(1); opacity: 0; }",
              "}",
            ]
          : [
              ".loader {",
              "  display: inline-flex;",
              `  gap: ${Math.max(2, Math.round(size / 8))}px;`,
              `  height: ${size}px;`,
              `  align-items: ${kind === "dots" ? "center" : "stretch"};`,
              "}",
              ".loader span {",
              `  width: ${Math.round(size / (kind === "dots" ? 4 : 6))}px;`,
              ...(kind === "dots" ? ["  aspect-ratio: 1;", "  border-radius: 50%;"] : ["  border-radius: 2px;"]),
              `  background: ${col};`,
              `  animation: loader ${ms}ms ease-in-out infinite;`,
              "}",
              ...stagger(kids),
              kind === "dots"
                ? "@keyframes loader { 0%, 100% { transform: translateY(40%); opacity: 0.4; } 50% { transform: translateY(-40%); opacity: 1; } }"
                : "@keyframes loader { 0%, 100% { transform: scaleY(0.3); } 50% { transform: scaleY(1); } }",
            ];
    return [
      html,
      "",
      ...css,
      "/* Less motion: keep it moving (a still spinner looks frozen) but slower. */",
      "@media (prefers-reduced-motion: reduce) {",
      `  .loader, .loader span { animation-duration: ${ms * 3}ms; }`,
      "}",
    ].join("\n");
  },
  examples: [
    {
      name: "a blue ring",
      input: null,
      expect: (s) =>
        s.startsWith('<div class="loader" role="status" aria-label="Loading"></div>\n\n.loader {\n  width: 40px;') &&
        s.includes("border-top-color: #3b82f6;") &&
        s.includes("animation: loader 800ms linear infinite;") &&
        s.includes("animation-duration: 2400ms;"),
    },
    {
      name: "edge: dots get three staggered spans",
      input: null,
      opts: { kind: "dots", speed: 1200 },
      expect: (s) =>
        s.includes("<span></span><span></span><span></span>") &&
        s.includes(".loader span:nth-child(1) { animation-delay: -900ms; }") &&
        s.includes(".loader span:nth-child(3) { animation-delay: -300ms; }"),
    },
    {
      name: "edge: bars",
      input: null,
      opts: { kind: "bars" },
      expect: (s) => (s.match(/<span>/g) ?? []).length === 4 && s.includes("scaleY"),
    },
    { name: "invalid: bad color", input: null, opts: { color: "spin" }, error: "isn't a color" },
  ],
};
export default def;
