import { type ToolDef } from "../../core/types";

const def: ToolDef<string, string, Record<string, never>> = {
  id: "json-escape",
  name: "JSON Escape",
  category: "Data",
  template: "text",
  keywords: [
    "escape json string",
    "json stringify text",
    "escape quotes for json",
    "text to json string",
    "escape newlines",
  ],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Turn any text into a JSON string: quotes, backslashes, line breaks and tabs escaped, ready to paste inside JSON.",
  async run(text) {
    return text ? JSON.stringify(text) : "";
  },
  examples: [
    { name: "quotes and line breaks", input: 'She said "hi"\nC:\\temp', expect: '"She said \\"hi\\"\\nC:\\\\temp"' },
    { name: "edge: unicode stays readable", input: "café\t✓", expect: '"café\\t✓"' },
    { name: "edge: empty gives nothing", input: "", expect: "" },
  ],
};
export default def;
