import { ToolError, type ToolDef } from "../../core/types";

type Opt = { mode: "auto" | "to-json" | "to-ndjson" };

const def: ToolDef<string, string, Opt> = {
  id: "ndjson-json-lines-converter",
  name: "NDJSON / JSON Lines Converter",
  category: "Developer",
  template: "converter",
  keywords: ["ndjson", "json lines", "jsonl", "json array", "convert", "logs", "stream"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about: "One JSON value per line to a JSON array, and back. Points to the line that doesn't parse.",
  options: {
    defaults: { mode: "auto" },
    fields: [
      {
        key: "mode",
        label: "Direction",
        type: "segmented",
        choices: [
          ["auto", "Auto"],
          ["to-json", "Lines → array"],
          ["to-ndjson", "Array → lines"],
        ],
      },
    ],
  },
  async run(text, o) {
    const s = text.trim();
    if (!s) return "";
    let whole: unknown = undefined;
    if (o.mode !== "to-json" && s.startsWith("["))
      try {
        whole = JSON.parse(s);
      } catch {
        if (o.mode === "to-ndjson") throw new ToolError("This isn't a JSON array.");
      }
    if (Array.isArray(whole)) return whole.map((v) => JSON.stringify(v)).join("\n");
    if (o.mode === "to-ndjson") throw new ToolError("Give a JSON array to turn into lines.");
    const out: unknown[] = [];
    const lines = s.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]!.trim();
      if (!line) continue;
      try {
        out.push(JSON.parse(line));
      } catch (e) {
        throw new ToolError(`Line ${i + 1} isn't JSON: ${(e as Error).message}`);
      }
    }
    return JSON.stringify(out, null, 2);
  },
  examples: [
    {
      name: "lines to array",
      input: '{"a":1}\n{"a":2}\n\n"x"',
      expect: '[\n  {\n    "a": 1\n  },\n  {\n    "a": 2\n  },\n  "x"\n]',
    },
    { name: "edge: array to lines", input: '[{"a": 1}, [2, 3], null]', expect: '{"a":1}\n[2,3]\nnull' },
    { name: "invalid: a bad line", input: '{"a":1}\n{a:2}', error: "Line 2 isn't JSON" },
  ],
};
export default def;
