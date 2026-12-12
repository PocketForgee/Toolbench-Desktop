import type { ToolDef } from "../../core/types";

type Opt = { other: string };
type Entry = { key: string; line: number; empty: boolean };
type Report = { entries: Entry[]; problems: string[]; warnings: string[] };

/** Reads a .env the way dotenv does (export prefix, quotes, multi-line double quotes, # comments). Values are never kept. */
export function readEnv(text: string): Report {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  const r: Report = { entries: [], problems: [], warnings: [] };
  const first = new Map<string, number>();
  for (let i = 0; i < lines.length; i++) {
    const n = i + 1;
    const raw = lines[i]!;
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const m = /^(export\s+)?([^=]*?)(\s*)=(\s*)(.*)$/.exec(line);
    if (!m) {
      r.problems.push(`Line ${n}: no = sign. Write it as NAME=value.`);
      continue;
    }
    const key = m[2]!.trim();
    let value = m[5]!;
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) {
      r.problems.push(
        key
          ? `Line ${n}: “${key}” isn't a valid name. Use letters, digits and _, not starting with a digit.`
          : `Line ${n}: the name before = is missing.`,
      );
      continue;
    }
    if (m[3] || m[4])
      r.warnings.push(`Line ${n}: spaces around = in ${key}. dotenv trims them; Docker's --env-file keeps them.`);
    const q = value[0];
    if (q === '"' || q === "'" || q === "`") {
      let body = value.slice(1);
      let end = body.search(q === '"' ? /(?<!\\)"/ : new RegExp(q));
      // Double quotes may run over several lines.
      while (end < 0 && q === '"' && i + 1 < lines.length) {
        body += "\n" + lines[++i];
        end = body.search(/(?<!\\)"/);
      }
      if (end < 0) {
        r.problems.push(`Line ${n}: the ${q} quote in ${key} is never closed.`);
        continue;
      }
      const rest = body.slice(end + 1).trim();
      if (rest && !rest.startsWith("#"))
        r.warnings.push(`Line ${n}: text after the closing quote in ${key} is ignored.`);
      value = body.slice(0, end);
    } else {
      value = value.replace(/\s+#.*$/, "").trim();
      if (/\s/.test(value))
        r.warnings.push(`Line ${n}: ${key} has spaces but no quotes; a shell reading this file would split it.`);
    }
    const prev = first.get(key);
    if (prev)
      r.warnings.push(`Line ${n}: ${key} is set again (first on line ${prev}); the last one wins in most loaders.`);
    else first.set(key, n);
    r.entries.push({ key, line: n, empty: value === "" });
  }
  return r;
}

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

const def: ToolDef<string, string, Opt> = {
  id: "env-validator-and-diff",
  name: ".env Validator & Diff",
  category: "Developer",
  template: "text",
  keywords: [".env", "dotenv", "env file", "environment variables", "env example", "missing variables", "config check"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Checks a .env file for bad names, unclosed quotes, repeats and stray spaces, and compares it with .env.example to list missing and extra variables. Values are never shown.",
  options: {
    defaults: { other: "" },
    fields: [
      {
        key: "other",
        label: "Compare with (optional)",
        type: "text",
        multiline: true,
        placeholder: "Paste .env.example here",
        hint: "Lists names missing from either file",
      },
    ],
  },
  async run(text, o) {
    if (!text.trim()) return "";
    const env = readEnv(text);
    const out = [
      `${plural(new Set(env.entries.map((e) => e.key)).size, "variable")}, ${plural(env.problems.length, "problem")}, ${plural(env.warnings.length, "warning")}`,
    ];
    if (env.problems.length) out.push("", "Problems", ...env.problems);
    if (env.warnings.length) out.push("", "Warnings", ...env.warnings);
    const empty = [...new Set(env.entries.filter((e) => e.empty).map((e) => e.key))];
    const other = typeof o.other === "string" && o.other.trim() ? readEnv(o.other) : undefined;
    if (other) {
      const mine = new Set(env.entries.map((e) => e.key));
      const theirs = new Set(other.entries.map((e) => e.key));
      const missing = [...theirs].filter((k) => !mine.has(k));
      const extra = [...mine].filter((k) => !theirs.has(k));
      out.push(
        "",
        "Compared with the other file",
        missing.length ? `Missing here: ${missing.join(", ")}` : "Nothing missing.",
        ...(extra.length ? [`Only in this file: ${extra.join(", ")}`] : []),
      );
    }
    if (empty.length) out.push("", `Empty: ${empty.join(", ")}`);
    return out.join("\n");
  },
  examples: [
    {
      name: "a clean file",
      input: '# app\nexport PORT=3000\nDATABASE_URL="postgres://u:p@db/app"\nAPI_KEY=abc123 # prod key',
      expect: "3 variables, 0 problems, 0 warnings",
    },
    {
      name: "edge: problems, a multi-line value, and a diff with .env.example",
      input: 'PORT = 3000\nAPI KEY=x\nCERT="line1\nline2"\nPORT=4000\nNAME=Ana Lima\nTOKEN=\nBROKEN=\'oops',
      opts: { other: "PORT=\nTOKEN=\nSENTRY_DSN=" },
      expect:
        "4 variables, 2 problems, 3 warnings\n\nProblems\nLine 2: “API KEY” isn't a valid name. Use letters, digits and _, not starting with a digit.\nLine 8: the ' quote in BROKEN is never closed.\n\nWarnings\nLine 1: spaces around = in PORT. dotenv trims them; Docker's --env-file keeps them.\nLine 5: PORT is set again (first on line 1); the last one wins in most loaders.\nLine 6: NAME has spaces but no quotes; a shell reading this file would split it.\n\nCompared with the other file\nMissing here: SENTRY_DSN\nOnly in this file: CERT, NAME\n\nEmpty: TOKEN",
    },
    {
      name: "edge: secrets never appear in the report",
      input: "SECRET=hunter2\nSECRET=hunter3",
      expect: (s) => !s.includes("hunter") && s.includes("SECRET is set again"),
    },
  ],
};
export default def;
