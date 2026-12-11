import { ToolError, type ToolDef } from "../../core/types";

type Opt = { mode: "auto" | "to-json" | "to-toml" };

/** TOML dates come back as Date-like objects; JSON gets their TOML text. */
const plain = (v: unknown): unknown =>
  v instanceof Date
    ? v.toISOString()
    : Array.isArray(v)
      ? v.map(plain)
      : v && typeof v === "object"
        ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plain(x)]))
        : v;

function nullPath(v: unknown, path = ""): string | null {
  if (v === null) return path || "(top level)";
  if (Array.isArray(v)) {
    for (let i = 0; i < v.length; i++) {
      const p = nullPath(v[i], `${path}[${i}]`);
      if (p) return p;
    }
  } else if (v && typeof v === "object")
    for (const [k, x] of Object.entries(v)) {
      const p = nullPath(x, path ? `${path}.${k}` : k);
      if (p) return p;
    }
  return null;
}

const def: ToolDef<string, string, Opt> = {
  id: "toml-json",
  name: "TOML ↔ JSON",
  category: "Developer",
  template: "converter",
  keywords: ["toml", "json", "convert", "cargo.toml", "pyproject", "config"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about: "TOML to JSON and back, following TOML 1.0.",
  options: {
    defaults: { mode: "auto" },
    fields: [
      {
        key: "mode",
        label: "Direction",
        type: "segmented",
        choices: [
          ["auto", "Auto"],
          ["to-json", "TOML → JSON"],
          ["to-toml", "JSON → TOML"],
        ],
      },
    ],
  },
  async run(text, o) {
    const s = text.trim();
    if (!s) return "";
    const toml = await import("smol-toml");
    const toToml =
      o.mode === "to-toml" || (o.mode !== "to-json" && /^[[{]/.test(s) && !/^\[[\w."' -]+\]\s*(\n|$)/.test(s));
    if (toToml) {
      let data: unknown;
      try {
        data = JSON.parse(s);
      } catch (e) {
        throw new ToolError(`Not valid JSON: ${(e as Error).message}`);
      }
      if (!data || typeof data !== "object" || Array.isArray(data))
        throw new ToolError("TOML needs a JSON object at the top level.");
      const at = nullPath(data);
      if (at) throw new ToolError(`TOML has no null; ${at} is null.`);
      try {
        return toml.stringify(data).trim();
      } catch (e) {
        throw new ToolError(`Can't write this as TOML: ${(e as Error).message}`);
      }
    }
    try {
      return JSON.stringify(plain(toml.parse(s)), null, 2);
    } catch (e) {
      const err = e as { line?: number; column?: number; message: string };
      const msg = err.message.split("\n")[0]!.replace(/^Invalid TOML document: /, "");
      throw new ToolError(err.line ? `Line ${err.line}, column ${err.column}: ${msg}` : msg);
    }
  },
  examples: [
    {
      name: "a Cargo.toml",
      input:
        '[package]\nname = "demo"\nversion = "0.1.0"\n\n[dependencies]\nserde = { version = "1", features = ["derive"] }',
      expect: JSON.stringify(
        {
          package: { name: "demo", version: "0.1.0" },
          dependencies: { serde: { version: "1", features: ["derive"] } },
        },
        null,
        2,
      ),
    },
    {
      name: "edge: JSON to TOML",
      input: '{"title":"x","owner":{"name":"Ana","tags":["a","b"]}}',
      expect: (o) => o.includes('title = "x"') && o.includes("[owner]") && o.includes('tags = [ "a", "b" ]'),
    },
    { name: "invalid: null has no TOML form", input: '{"a":{"b":null}}', error: "a.b is null" },
    { name: "invalid: bad TOML", input: "a = ", opts: { mode: "to-json" }, error: "Line 1" },
  ],
};
export default def;
