import { ToolError, type ToolDef } from "../../core/types";

type Opt = { to: "auto" | "json" | "yaml" };

const def: ToolDef<string, string, Opt> = {
  id: "yaml-json",
  name: "YAML ⇄ JSON",
  category: "Data",
  template: "converter",
  keywords: ["yaml to json", "json to yaml", "convert yaml", "yml json", "kubernetes yaml json"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Turn YAML into JSON or JSON into YAML. Auto picks the direction from what you paste. Anchors and multi-line strings are read; a mistake is pointed out by line.",
  options: {
    defaults: { to: "auto" },
    fields: [
      {
        key: "to",
        label: "Make",
        type: "segmented",
        choices: [
          ["auto", "Auto"],
          ["json", "JSON"],
          ["yaml", "YAML"],
        ],
      },
    ],
  },
  async run(text, o) {
    const s = text.trim();
    if (!s) return "";
    const YAML = await import("yaml");
    const toYaml = o.to === "yaml" || (o.to === "auto" && /^[[{]/.test(s));
    if (toYaml) {
      let v: unknown;
      try {
        v = JSON.parse(s);
      } catch (e) {
        throw new ToolError(`This isn't valid JSON: ${(e as Error).message}`);
      }
      return YAML.stringify(v, { lineWidth: 0 }).trimEnd();
    }
    const doc = YAML.parseDocument(s);
    if (doc.errors.length) {
      const e = doc.errors[0]!;
      throw new ToolError(
        `This isn't valid YAML${e.linePos ? ` (line ${e.linePos[0].line})` : ""}: ${e.message.split("\n")[0]}`,
      );
    }
    try {
      return JSON.stringify(doc.toJS({ maxAliasCount: 1000 }), null, 2);
    } catch (e) {
      throw new ToolError(`This YAML can't be read: ${(e as Error).message}`);
    }
  },
  examples: [
    {
      name: "yaml to json",
      input: "name: Ana\ntags:\n  - a\n  - b\n",
      expect: '{\n  "name": "Ana",\n  "tags": [\n    "a",\n    "b"\n  ]\n}',
    },
    { name: "edge: json to yaml", input: '{"a":{"b":[1,2]}}', expect: "a:\n  b:\n    - 1\n    - 2" },
    { name: "invalid: bad indentation", input: "a: 1\n b: 2\n  - c", opts: { to: "json" }, error: "isn't valid YAML" },
  ],
};
export default def;
