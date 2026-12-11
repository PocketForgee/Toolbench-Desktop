import type { ToolDef } from "../../core/types";
import { indentOpts, prettify } from "../_lib/prettier";

type Opt = { indent: "2" | "4" };

const def: ToolDef<string, string, Opt> = {
  id: "graphql-formatter",
  name: "GraphQL Formatter",
  category: "Developer",
  template: "text",
  keywords: ["graphql", "gql", "format", "query", "schema", "sdl", "beautify", "prettier"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about: "Formats GraphQL queries and schemas.",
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
    return (await prettify(text, "graphql", { parser: "graphql", ...indentOpts(o.indent) })).trimEnd();
  },
  examples: [
    {
      name: "a query",
      input: "query{user(id:1){name friends(first:2){name}}}",
      expect: "query {\n  user(id: 1) {\n    name\n    friends(first: 2) {\n      name\n    }\n  }\n}",
    },
    {
      name: "edge: schema",
      input: "type User{id:ID! name:String}",
      expect: "type User {\n  id: ID!\n  name: String\n}",
    },
    { name: "invalid: unclosed", input: "query { user", error: "Line 1" },
  ],
};
export default def;
