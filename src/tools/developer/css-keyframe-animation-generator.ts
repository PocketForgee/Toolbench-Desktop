import { ToolError, type ToolDef } from "../../core/types";
import { int } from "../_lib/random";

type Opt = {
  preset: string;
  name: string;
  duration: number;
  easing: string;
  delay: number;
  iterations: number;
  direction: "normal" | "alternate";
  fill: "both" | "forwards" | "none";
};

const PRESETS: Record<string, [label: string, frames: string[], loops?: boolean]> = {
  "fade-in": ["Fade in", ["from { opacity: 0; }", "to { opacity: 1; }"]],
  "fade-out": ["Fade out", ["from { opacity: 1; }", "to { opacity: 0; }"]],
  "slide-up": [
    "Slide up",
    ["from { opacity: 0; transform: translateY(16px); }", "to { opacity: 1; transform: translateY(0); }"],
  ],
  "slide-down": [
    "Slide down",
    ["from { opacity: 0; transform: translateY(-16px); }", "to { opacity: 1; transform: translateY(0); }"],
  ],
  "slide-in-left": [
    "Slide in from left",
    ["from { opacity: 0; transform: translateX(-24px); }", "to { opacity: 1; transform: translateX(0); }"],
  ],
  "slide-in-right": [
    "Slide in from right",
    ["from { opacity: 0; transform: translateX(24px); }", "to { opacity: 1; transform: translateX(0); }"],
  ],
  "zoom-in": ["Zoom in", ["from { opacity: 0; transform: scale(0.9); }", "to { opacity: 1; transform: scale(1); }"]],
  pop: [
    "Pop",
    [
      "0% { opacity: 0; transform: scale(0.8); }",
      "60% { opacity: 1; transform: scale(1.05); }",
      "100% { transform: scale(1); }",
    ],
  ],
  bounce: ["Bounce", ["0%, 100% { transform: translateY(0); }", "50% { transform: translateY(-12px); }"], true],
  shake: [
    "Shake",
    [
      "0%, 100% { transform: translateX(0); }",
      "20%, 60% { transform: translateX(-6px); }",
      "40%, 80% { transform: translateX(6px); }",
    ],
  ],
  pulse: ["Pulse", ["0%, 100% { transform: scale(1); }", "50% { transform: scale(1.05); }"], true],
  spin: ["Spin", ["from { transform: rotate(0deg); }", "to { transform: rotate(360deg); }"], true],
};
const EASE: [string, string][] = [
  ["ease-out", "Ease out (entrances)"],
  ["ease-in-out", "Ease in and out"],
  ["ease-in", "Ease in (exits)"],
  ["linear", "Linear (spinners)"],
  ["ease", "Ease"],
  ["cubic-bezier(0.34, 1.56, 0.64, 1)", "Overshoot"],
];

const def: ToolDef<null, string, Opt> = {
  id: "css-keyframe-animation-generator",
  name: "CSS Keyframe Animation Generator",
  category: "Developer",
  template: "generator",
  keywords: [
    "css animation",
    "keyframes",
    "@keyframes",
    "fade in css",
    "slide animation",
    "spinner css",
    "animation shorthand",
  ],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Writes a @keyframes rule and the animation shorthand for common moves (fade, slide, zoom, pop, bounce, shake, pulse, spin), with a reduced-motion fallback included.",
  options: {
    defaults: {
      preset: "slide-up",
      name: "",
      duration: 400,
      easing: "ease-out",
      delay: 0,
      iterations: 1,
      direction: "normal",
      fill: "both",
    },
    fields: [
      { key: "preset", label: "Move", type: "select", choices: Object.entries(PRESETS).map(([k, [l]]) => [k, l]) },
      { key: "name", label: "Name (optional)", type: "text", placeholder: "slide-up" },
      { key: "duration", label: "Duration", type: "number", min: 1, max: 60000, step: 50, unit: "ms" },
      { key: "easing", label: "Easing", type: "select", choices: EASE },
      { key: "delay", label: "Delay", type: "number", min: 0, max: 60000, step: 50, unit: "ms" },
      { key: "iterations", label: "Times (0 = forever)", type: "number", min: 0, max: 100 },
      {
        key: "direction",
        label: "Direction",
        type: "segmented",
        choices: [
          ["normal", "Forward"],
          ["alternate", "Back and forth"],
        ],
      },
      {
        key: "fill",
        label: "Before and after",
        type: "segmented",
        choices: [
          ["both", "Hold first and last frame"],
          ["forwards", "Hold last frame"],
          ["none", "Neither"],
        ],
      },
    ],
  },
  async run(_, o) {
    const key = Object.hasOwn(PRESETS, o.preset) ? o.preset : "slide-up";
    const [, frames, loops] = PRESETS[key]!;
    const name = (typeof o.name === "string" ? o.name.trim() : "") || key;
    if (!/^-?[A-Za-z_][\w-]*$/.test(name) || /^(none|initial|inherit|unset|revert)$/i.test(name))
      throw new ToolError("The name must be a CSS name: letters, digits, - and _, not starting with a digit.");
    const easing = EASE.some(([e]) => e === o.easing) ? o.easing : "ease-out";
    const times = int(o.iterations, 0, 100, loops ? 0 : 1);
    const delay = int(o.delay, 0, 60000, 0);
    const parts = [
      name,
      `${int(o.duration, 1, 60000, 400)}ms`,
      easing,
      ...(delay ? [`${delay}ms`] : []),
      ...(times !== 1 ? [times ? String(times) : "infinite"] : []),
      ...(o.direction === "alternate" ? ["alternate"] : []),
      ...(o.fill === "forwards" || o.fill === "both" ? [o.fill] : []),
    ];
    return [
      `@keyframes ${name} {\n${frames.map((f) => `  ${f}`).join("\n")}\n}`,
      `.${name} {\n  animation: ${parts.join(" ")};\n}`,
      `@media (prefers-reduced-motion: reduce) {\n  .${name} {\n    animation: none;\n  }\n}`,
    ].join("\n\n");
  },
  examples: [
    {
      name: "a slide-up entrance",
      input: null,
      expect:
        "@keyframes slide-up {\n  from { opacity: 0; transform: translateY(16px); }\n  to { opacity: 1; transform: translateY(0); }\n}\n\n.slide-up {\n  animation: slide-up 400ms ease-out both;\n}\n\n@media (prefers-reduced-motion: reduce) {\n  .slide-up {\n    animation: none;\n  }\n}",
    },
    {
      name: "edge: a spinner that runs forever, own name",
      input: null,
      opts: { preset: "spin", name: "loader", duration: 800, easing: "linear", iterations: 0, fill: "none" },
      expect: (s) => s.startsWith("@keyframes loader {") && s.includes("animation: loader 800ms linear infinite;"),
    },
    {
      name: "edge: delay, three times, back and forth",
      input: null,
      opts: { preset: "pulse", delay: 200, iterations: 3, direction: "alternate" },
      expect: (s) => s.includes("animation: pulse 400ms ease-out 200ms 3 alternate both;"),
    },
    { name: "invalid: name starts with a digit", input: null, opts: { name: "3d" }, error: "CSS name" },
  ],
};
export default def;
