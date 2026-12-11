import type { ToolDef } from "../../core/types";
import { sqlMinify } from "../_lib/minify";

const def: ToolDef<string, string> = {
  id: "sql-minifier",
  name: "SQL Minifier",
  category: "Developer",
  template: "text",
  keywords: ["sql", "minify", "compress", "one line", "strip comments", "query"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about: "Puts SQL on one line: drops comments and extra spaces, leaves strings and hints alone.",
  async run(text) {
    return sqlMinify(text);
  },
  examples: [
    {
      name: "a commented query",
      input: "SELECT id, -- the key\n  name\nFROM users /* all of them */\nWHERE name = 'a  b' ;",
      expect: "SELECT id,name FROM users WHERE name = 'a  b';",
    },
    {
      name: "edge: hints and dollar quotes stay",
      input: "SELECT /*+ INDEX(t i) */ $$ a  b $$",
      expect: "SELECT /*+ INDEX(t i) */ $$ a  b $$",
    },
    { name: "edge: minus signs keep apart", input: "SELECT a - -1", expect: "SELECT a - -1" },
  ],
};
export default def;
