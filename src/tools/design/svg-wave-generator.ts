import type { ToolDef } from "../../core/types";
import { colorOpt, hex } from "../_lib/color";
import { int, randomIndex } from "../_lib/random";
import { smoothPath, svgUrl } from "../_lib/svg";

type Opt = { color: string; waves: number; height: number; layers: number; side: "bottom" | "top"; random: boolean };

const W = 1440;
const H = 320;

const def: ToolDef<null, string, Opt> = {
  id: "svg-wave-generator",
  name: "SVG Wave Generator",
  category: "Design",
  template: "generator",
  keywords: ["svg wave", "wave divider", "section divider", "wavy background", "layered waves", "svg shape"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "A smooth SVG wave for section dividers: how many crests, how tall, up to three fading layers, at the top or bottom. Random makes each crest a little different.",
  options: {
    defaults: { color: "#3b82f6", waves: 3, height: 50, layers: 1, side: "bottom", random: false },
    fields: [
      { key: "color", label: "Color", type: "color" },
      { key: "waves", label: "Crests", type: "slider", min: 1, max: 10 },
      { key: "height", label: "Height", type: "slider", min: 5, max: 100, ends: ["Gentle", "Tall"] },
      { key: "layers", label: "Layers", type: "slider", min: 1, max: 3 },
      {
        key: "side",
        label: "Sits at the",
        type: "segmented",
        choices: [
          ["bottom", "Bottom"],
          ["top", "Top"],
        ],
      },
      { key: "random", label: "Uneven crests", type: "toggle", hint: "Press Again for another" },
    ],
  },
  async run(_, o) {
    const c = hex(colorOpt(o.color));
    const waves = int(o.waves, 1, 20, 3);
    const amp = (int(o.height, 1, 100, 50) / 100) * (H / 2.5);
    const layers = int(o.layers, 1, 3, 1);
    const top = o.side === "top";
    const paths: string[] = [];
    for (let j = layers - 1; j >= 0; j--) {
      const mid = H * 0.5 - j * 28;
      const n = waves * 2;
      const pts: [number, number][] = Array.from({ length: n + 1 }, (_, i) => {
        const jitter = o.random === true ? 0.5 + randomIndex(101) / 100 : 1;
        // Back layers shift half a crest so the waves don't line up.
        const sign = (i + j) % 2 === 0 ? -1 : 1;
        // Keep crests inside the box, so the curve's control points stay near it too.
        return [(W * i) / n, Math.min(H - 16, Math.max(16, mid + sign * amp * jitter * (1 - j * 0.2)))];
      });
      if (top) pts.forEach((p) => (p[1] = H - p[1]));
      const close = top ? `L${W},0L0,0Z` : `L${W},${H}L0,${H}Z`;
      const opacity = j === 0 ? "" : ` fill-opacity="${[1, 0.5, 0.25][j]}"`;
      paths.push(`  <path fill="${c}"${opacity} d="${smoothPath(pts)}${close}"/>`);
    }
    return [
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">`,
      ...paths,
      "</svg>",
    ].join("\n");
  },
  preview: (out) => [
    {
      style: {
        backgroundImage: svgUrl(out),
        backgroundSize: "100% 100%",
        backgroundColor: "#ffffff",
        minHeight: "120px",
      },
    },
  ],
  examples: [
    {
      name: "three blue crests",
      input: null,
      expect: (s) =>
        s.startsWith(
          '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1440 320" preserveAspectRatio="none">\n  <path fill="#3b82f6" d="M0,96C',
        ) &&
        s.endsWith('L1440,320L0,320Z"/>\n</svg>') &&
        (s.match(/C/g) ?? []).length === 6,
    },
    {
      name: "edge: three layers at the top",
      input: null,
      opts: { layers: 3, side: "top" },
      expect: (s) =>
        (s.match(/<path/g) ?? []).length === 3 && s.includes('fill-opacity="0.25"') && s.includes("L1440,0L0,0Z"),
    },
    {
      name: "edge: uneven crests stay inside the box",
      input: null,
      opts: { random: true, height: 100, waves: 10 },
      expect: (s) => [...s.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].every((m) => Number(m[2]) >= -24 && Number(m[2]) <= 344),
    },
    { name: "invalid: bad color", input: null, opts: { color: "ocean" }, error: "isn't a color" },
  ],
};
export default def;
