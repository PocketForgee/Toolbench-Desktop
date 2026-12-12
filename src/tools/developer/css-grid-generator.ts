import { ToolError, type ToolDef } from "../../core/types";
import { int } from "../_lib/random";

type Opt = {
  columns: number;
  rows: number;
  fill: "fixed" | "fit" | "fill";
  min: number;
  colGap: number;
  rowGap: number;
  areas: string;
};

/** Named areas from lines like "header header": every name must cover one rectangle. */
export function parseAreas(text: string): string[][] {
  const grid = text
    .split(/\r?\n/)
    .map((l) => l.trim().replace(/^"|"$/g, "").trim())
    .filter(Boolean)
    .map((l) => l.split(/\s+/));
  const cols = grid[0]?.length ?? 0;
  grid.forEach((r, i) => {
    if (r.length !== cols)
      throw new ToolError(`Area row ${i + 1} has ${r.length} cell${r.length === 1 ? "" : "s"}; the first has ${cols}.`);
    for (const c of r)
      if (!/^(\.+|[A-Za-z_][\w-]*)$/.test(c))
        throw new ToolError(`“${c}” can't be an area name. Use letters, digits, - or _, or . for empty.`);
  });
  const box = new Map<string, [number, number, number, number, number]>();
  grid.forEach((r, y) =>
    r.forEach((c, x) => {
      if (c.startsWith(".")) return;
      const b = box.get(c) ?? [y, x, y, x, 0];
      box.set(c, [Math.min(b[0], y), Math.min(b[1], x), Math.max(b[2], y), Math.max(b[3], x), b[4] + 1]);
    }),
  );
  for (const [name, [y0, x0, y1, x1, n]] of box)
    if (n !== (y1 - y0 + 1) * (x1 - x0 + 1))
      throw new ToolError(`“${name}” must fill one rectangle; CSS can't make L shapes or split areas.`);
  return grid;
}

const def: ToolDef<null, string, Opt> = {
  id: "css-grid-generator",
  name: "CSS Grid Generator",
  category: "Developer",
  template: "generator",
  keywords: ["css grid", "grid template", "grid-template-areas", "responsive grid", "auto-fit minmax", "layout"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Writes CSS grid code: equal columns, a responsive auto-fit grid that wraps cards, or a page layout from named areas you draw in text. Checks that every area is a rectangle.",
  options: {
    defaults: { columns: 3, rows: 0, fill: "fixed", min: 240, colGap: 16, rowGap: 16, areas: "" },
    fields: [
      {
        key: "fill",
        label: "Columns",
        type: "segmented",
        choices: [
          ["fixed", "A set number"],
          ["fit", "As many as fit"],
          ["fill", "Fill, keep empty tracks"],
        ],
      },
      { key: "columns", label: "Number of columns", type: "slider", min: 1, max: 12, when: (o) => o.fill === "fixed" },
      {
        key: "min",
        label: "Narrowest column",
        type: "number",
        min: 40,
        max: 1200,
        unit: "px",
        when: (o) => o.fill !== "fixed",
      },
      { key: "rows", label: "Rows (0 = as many as needed)", type: "slider", min: 0, max: 12 },
      { key: "colGap", label: "Column gap", type: "number", min: 0, max: 200, unit: "px" },
      { key: "rowGap", label: "Row gap", type: "number", min: 0, max: 200, unit: "px" },
      {
        key: "areas",
        label: "Named areas (optional)",
        type: "text",
        multiline: true,
        placeholder: "header header\nside main\nfooter footer",
        hint: "One row per line; . leaves a cell empty. Sets the columns and rows",
      },
    ],
  },
  async run(_, o) {
    const areas = parseAreas(typeof o.areas === "string" ? o.areas : "");
    const cg = int(o.colGap, 0, 200, 16);
    const rg = int(o.rowGap, 0, 200, 16);
    const cols = areas.length
      ? `repeat(${areas[0]!.length}, minmax(0, 1fr))`
      : o.fill === "fit" || o.fill === "fill"
        ? `repeat(auto-${o.fill}, minmax(min(${int(o.min, 40, 1200, 240)}px, 100%), 1fr))`
        : `repeat(${int(o.columns, 1, 12, 3)}, minmax(0, 1fr))`;
    const rows = areas.length || int(o.rows, 0, 12, 0);
    const width = Math.max(...areas.flatMap((r) => r.map((c) => c.length)), 0);
    const lines = [
      ".grid {",
      "  display: grid;",
      `  grid-template-columns: ${cols};`,
      ...(rows ? [`  grid-template-rows: repeat(${rows}, auto);`] : []),
      ...(areas.length
        ? [
            "  grid-template-areas:",
            ...areas.map(
              (r, i) =>
                `    "${r
                  .map((c) => c.padEnd(width))
                  .join(" ")
                  .trimEnd()}"${i === areas.length - 1 ? ";" : ""}`,
            ),
          ]
        : []),
      `  gap: ${rg === cg ? `${cg}px` : `${rg}px ${cg}px`};`,
      "}",
    ];
    const names = [...new Set(areas.flat().filter((c) => !c.startsWith(".")))];
    const rules = names.map((n) => `.${n} { grid-area: ${n}; }`).join("\n");
    return rules ? `${lines.join("\n")}\n\n${rules}` : lines.join("\n");
  },
  examples: [
    {
      name: "three equal columns",
      input: null,
      expect: ".grid {\n  display: grid;\n  grid-template-columns: repeat(3, minmax(0, 1fr));\n  gap: 16px;\n}",
    },
    {
      name: "edge: cards that wrap, different gaps",
      input: null,
      opts: { fill: "fit", min: 200, rowGap: 24 },
      expect:
        ".grid {\n  display: grid;\n  grid-template-columns: repeat(auto-fit, minmax(min(200px, 100%), 1fr));\n  gap: 24px 16px;\n}",
    },
    {
      name: "edge: a page layout from areas",
      input: null,
      opts: { areas: "header header\nside   main\n.      footer" },
      expect:
        '.grid {\n  display: grid;\n  grid-template-columns: repeat(2, minmax(0, 1fr));\n  grid-template-rows: repeat(3, auto);\n  grid-template-areas:\n    "header header"\n    "side   main"\n    ".      footer";\n  gap: 16px;\n}\n\n.header { grid-area: header; }\n.side { grid-area: side; }\n.main { grid-area: main; }\n.footer { grid-area: footer; }',
    },
    { name: "invalid: an L-shaped area", input: null, opts: { areas: "a a\na b" }, error: "one rectangle" },
  ],
};
export default def;
