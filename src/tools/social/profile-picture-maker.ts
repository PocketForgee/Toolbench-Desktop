import { ToolError, type ToolDef } from "../../core/types";
import { col, esc, FONT, inkOn } from "../_lib/graphic";

type Opt = { name: string; shape: "circle" | "square"; style: "solid" | "gradient"; bg: string; auto: boolean };

const PALETTE = [
  "#e07a5f",
  "#3d405b",
  "#81b29a",
  "#f2cc8f",
  "#6d597a",
  "#457b9d",
  "#e63946",
  "#2a9d8f",
  "#bc6c25",
  "#5e60ce",
];

export function initials(name: string): string {
  const words = name
    .trim()
    .split(/[\s._-]+/)
    .filter(Boolean);
  if (!words.length) return "";
  const first = [...words[0]!][0] ?? "";
  const last = words.length > 1 ? ([...words[words.length - 1]!][0] ?? "") : ([...words[0]!][1] ?? "");
  return (first + last).toUpperCase();
}

/** The same name always gets the same colour. */
export function nameColor(name: string): string {
  let h = 0;
  for (const ch of name.trim().toLowerCase()) h = (h * 31 + ch.codePointAt(0)!) >>> 0;
  return PALETTE[h % PALETTE.length]!;
}

export function avatar(o: Opt): string {
  const ini = initials(String(o.name ?? ""));
  if (!ini) throw new ToolError("Type a name.");
  const bg = o.auto ? nameColor(o.name) : col(o.bg, "Background");
  const fill = o.style === "gradient" ? "url(#g)" : bg;
  const grad =
    o.style === "gradient"
      ? `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${bg}" stop-opacity="0.75"/><stop offset="1" stop-color="${bg}"/></linearGradient></defs>`
      : "";
  const shape =
    o.shape === "circle"
      ? `<circle cx="256" cy="256" r="256" fill="${fill}"/>`
      : `<rect width="512" height="512" fill="${fill}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">${grad}${shape}<text x="256" y="262" fill="${inkOn(bg)}" font-family="${esc(FONT)}" font-size="${ini.length > 1 ? 210 : 260}" font-weight="700" text-anchor="middle" dominant-baseline="central">${esc(ini)}</text></svg>`;
}

const def: ToolDef<null, string, Opt> = {
  id: "profile-picture-maker",
  name: "Profile Picture Maker",
  category: "Social",
  template: "generator",
  image: { name: "profile-picture", scale: 1 },
  keywords: ["initials avatar", "profile picture from name", "default avatar", "monogram picture"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Make a profile picture from a name's initials on a colour, as a 512 px circle or square: for accounts, team pages, chat groups and email. Automatic colour gives each name its own colour every time.",
  options: {
    defaults: { name: "Asha Verma", shape: "circle", style: "solid", bg: "#3d405b", auto: true },
    fields: [
      { key: "name", label: "Name", type: "text" },
      {
        key: "shape",
        label: "Shape",
        type: "segmented",
        choices: [
          ["circle", "Circle"],
          ["square", "Square"],
        ],
      },
      {
        key: "style",
        label: "Fill",
        type: "segmented",
        choices: [
          ["solid", "Solid"],
          ["gradient", "Soft gradient"],
        ],
      },
      { key: "auto", label: "Colour from the name", type: "toggle" },
      { key: "bg", label: "Colour", type: "color", when: (o) => !o.auto },
    ],
  },
  async run(_, o) {
    return avatar(o);
  },
  examples: [
    { name: "first and last initials", input: null, expect: (s) => s.includes(">AV</text>") && s.includes("<circle") },
    {
      name: "edge: one word gives its first two letters",
      input: null,
      opts: { name: "madonna", auto: false, bg: "#ffffff" },
      expect: (s) => s.includes(">MA</text>") && s.includes('fill="#111111"'),
    },
    { name: "invalid: no name", input: null, opts: { name: "" }, error: "Type a name" },
  ],
};
export default def;
