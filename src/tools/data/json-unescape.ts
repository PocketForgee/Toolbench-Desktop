import { ToolError, type ToolDef } from "../../core/types";

const def: ToolDef<string, string, Record<string, never>> = {
  id: "json-unescape",
  name: "JSON Unescape",
  category: "Data",
  template: "text",
  keywords: [
    "unescape json string",
    "json string to text",
    "remove backslashes json",
    "decode json escapes",
    "parse json string",
  ],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    'Turn an escaped JSON string back into plain text: \\n becomes a line break, \\" a quote, \\u00e9 an é. The outer quotes are optional.',
  async run(text) {
    const s = text.trim();
    if (!s) return "";
    const body = s.startsWith('"') && s.endsWith('"') && s.length > 1 ? s : `"${s.replace(/(^|[^\\])"/g, '$1\\"')}"`;
    try {
      const v: unknown = JSON.parse(body);
      if (typeof v !== "string") throw new Error("not a string");
      return v;
    } catch {
      throw new ToolError("This isn't an escaped JSON string: check for a lone backslash or a broken \\u code.");
    }
  },
  examples: [
    { name: "with quotes", input: '"line 1\\nline \\"2\\""', expect: 'line 1\nline "2"' },
    { name: "edge: without outer quotes, unicode codes", input: "caf\\u00e9 \\t ok", expect: "café \t ok" },
    { name: "invalid: lone backslash", input: "bad \\q", error: "isn't an escaped JSON string" },
  ],
};
export default def;
