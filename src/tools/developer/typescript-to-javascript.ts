import type { ToolDef } from "../../core/types";
import { prettify, syntaxError } from "../_lib/prettier";

type Opt = { jsx: "none" | "keep" | "react"; tidy: boolean };

const def: ToolDef<string, string, Opt> = {
  id: "typescript-to-javascript",
  name: "TypeScript to JavaScript",
  category: "Developer",
  template: "converter",
  keywords: ["typescript", "ts", "tsx", "javascript", "strip types", "transpile", "sucrase"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about: "Strips types, interfaces and enums from TypeScript and gives plain JavaScript.",
  options: {
    defaults: { jsx: "none", tidy: true },
    fields: [
      {
        key: "jsx",
        label: "JSX",
        type: "segmented",
        choices: [
          ["none", "None (.ts)"],
          ["keep", "Keep (.tsx)"],
          ["react", "To React calls"],
        ],
      },
      { key: "tidy", label: "Tidy layout", type: "toggle", hint: "Format the result with Prettier" },
    ],
  },
  async run(text, o) {
    if (!text.trim()) return "";
    const { transform } = await import("sucrase");
    let code: string;
    try {
      code = transform(text, {
        transforms: o.jsx === "keep" || o.jsx === "react" ? ["typescript", "jsx"] : ["typescript"],
        jsxRuntime: o.jsx === "keep" ? "preserve" : "classic",
        disableESTransforms: true,
      }).code;
    } catch (e) {
      throw syntaxError(e);
    }
    if (o.tidy === false) return code;
    try {
      return (await prettify(code, "babel", { parser: "babel" })).trimEnd();
    } catch {
      return code;
    }
  },
  examples: [
    {
      name: "types, interface, enum",
      input:
        "interface User { id: number }\nenum Role { Admin, User }\nexport function name(u: User, r: Role = Role.User): string {\n  return `${u.id}:${r}` as string;\n}",
      expect: (o) =>
        !/interface|: number|: string|as string/.test(o) &&
        o.includes("var Role;") &&
        o.includes("export function name(u, r = Role.User) {"),
    },
    {
      name: "edge: TSX kept as JSX",
      input: "const A = (p: { n: number }) => <b>{p.n}</b>;",
      opts: { jsx: "keep" },
      expect: "const A = (p) => <b>{p.n}</b>;",
    },
    { name: "invalid: syntax error", input: "let x: = 1", error: "Line 1" },
  ],
};
export default def;
