import { ToolError, type ToolDef } from "../../core/types";

type Opt = { indent: "2" | "4" };

const def: ToolDef<string, string, Opt> = {
  id: "yaml-formatter",
  name: "YAML Formatter",
  category: "Developer",
  template: "text",
  keywords: ["yaml", "yml", "format", "validate", "indent", "lint", "kubernetes", "compose"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about: "Checks YAML and re-indents it evenly. Comments and document breaks are kept.",
  options: {
    defaults: { indent: "2" },
    fields: [
      {
        key: "indent",
        label: "Indent",
        type: "segmented",
        choices: [
          ["2", "2 spaces"],
          ["4", "4 spaces"],
        ],
      },
    ],
  },
  async run(text, o) {
    if (!text.trim()) return "";
    const { parseAllDocuments } = await import("yaml");
    const docs = parseAllDocuments(text, { prettyErrors: true });
    if (!Array.isArray(docs)) return "";
    for (const d of docs) {
      const e = d.errors[0];
      if (e) {
        const at = e.linePos?.[0];
        throw new ToolError(
          `${at ? `Line ${at.line}, column ${at.col}: ` : ""}${e.message.split("\n")[0]!.replace(/ at line \d+, column \d+:?$/, "")}`,
        );
      }
    }
    const indent = o.indent === "4" ? 4 : 2;
    try {
      return docs
        .map((d) => d.toString({ indent, lineWidth: 0 }))
        .join("")
        .trimEnd();
    } catch (e) {
      // Problems found only while writing out, such as an alias before its anchor.
      throw new ToolError(`This YAML can't be written back: ${(e as Error).message}.`);
    }
  },
  examples: [
    {
      name: "uneven indents",
      input: "app:\n    name: demo\n    ports:\n          - 80\n          - 443",
      expect: "app:\n  name: demo\n  ports:\n    - 80\n    - 443",
    },
    {
      name: "edge: comments and two documents",
      input: "# first\na: 1\n---\nb:   [1,2]",
      expect: (o) => o.includes("# first") && o.includes("---") && o.includes("b: [ 1, 2 ]"),
    },
    { name: "invalid: tab indent", input: "a:\n\tb: 1", error: "Line 2" },
  ],
};
export default def;
