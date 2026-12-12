import { ToolError, type ToolDef } from "../../core/types";

type Opt = { format: "mermaid" | "dbml" | "text" };
type Col = {
  name: string;
  type: string;
  pk: boolean;
  nn: boolean;
  unique: boolean;
  ref?: [table: string, col: string];
};
type Table = { name: string; cols: Col[] };

const ident = (s: string) =>
  s
    .trim()
    .replace(/^[`"[]|[`"\]]$/g, "")
    .split(".")
    .pop()!
    .replace(/^[`"[]|[`"\]]$/g, "");

/** Splits on commas that aren't inside brackets. */
function topSplit(s: string): string[] {
  const out: string[] = [];
  let depth = 0,
    cur = "";
  for (const ch of s) {
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (ch === "," && depth === 0) {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  if (cur.trim()) out.push(cur);
  return out.map((x) => x.trim()).filter(Boolean);
}

const NAME = String.raw`(?:` + "`[^`]+`" + String.raw`|"[^"]+"|\[[^\]]+\]|[\w$]+)`;
const QUAL = `${NAME}(?:\\.${NAME})?`;

export function parseTables(sql: string): Table[] {
  const src = sql.replace(/--[^\n]*/g, "").replace(/\/\*[\s\S]*?\*\//g, "");
  const tables: Table[] = [];
  const re = new RegExp(
    String.raw`create\s+(?:temporary\s+|temp\s+)?table\s+(?:if\s+not\s+exists\s+)?(${QUAL})\s*\(`,
    "gi",
  );
  for (let m; (m = re.exec(src));) {
    // Find the bracket that closes the column list.
    let depth = 1,
      i = re.lastIndex;
    for (; i < src.length && depth; i++) depth += src[i] === "(" ? 1 : src[i] === ")" ? -1 : 0;
    const body = src.slice(re.lastIndex, i - 1);
    re.lastIndex = i;
    const t: Table = { name: ident(m[1]!), cols: [] };
    const later: string[] = [];
    for (const part of topSplit(body)) {
      if (/^(constraint\s+\S+\s+)?(primary\s+key|foreign\s+key|unique|check|key|index|exclude)\b/i.test(part))
        later.push(part);
      else {
        const cm = new RegExp(`^(${NAME})\\s*(.*)$`, "s").exec(part);
        if (!cm) continue;
        const rest = cm[2]!;
        const type =
          /^([a-z][\w ]*?(?:\([^)]*\))?(?:\[\])?)(?=\s|$)/i.exec(
            rest.replace(
              /\s+(not|null|primary|references|default|unique|check|constraint|generated|auto_increment|identity|collate)\b.*$/is,
              "",
            ),
          )?.[1] ?? "";
        const ref = new RegExp(`references\\s+(${QUAL})\\s*(?:\\(\\s*(${NAME})\\s*\\))?`, "i").exec(rest);
        t.cols.push({
          name: ident(cm[1]!),
          type: type.trim().toLowerCase() || "any",
          pk: /primary\s+key/i.test(rest),
          nn: /not\s+null/i.test(rest) || /primary\s+key/i.test(rest),
          unique: /\bunique\b/i.test(rest),
          ref: ref ? [ident(ref[1]!), ref[2] ? ident(ref[2]) : "id"] : undefined,
        });
      }
    }
    for (const c of later) {
      const cols = (s: string) => topSplit(s).map(ident);
      const pk = /primary\s+key\s*\(([^)]*)\)/i.exec(c);
      if (pk)
        for (const n of cols(pk[1]!)) {
          const col = t.cols.find((x) => x.name === n);
          if (col) Object.assign(col, { pk: true, nn: true });
        }
      const fk = new RegExp(
        `foreign\\s+key\\s*\\(([^)]*)\\)\\s*references\\s+(${QUAL})\\s*(?:\\(([^)]*)\\))?`,
        "i",
      ).exec(c);
      if (fk) {
        const from = cols(fk[1]!),
          to = fk[3] ? cols(fk[3]) : [];
        from.forEach((n, k) => {
          const col = t.cols.find((x) => x.name === n);
          if (col) col.ref = [ident(fk[2]!), to[k] ?? "id"];
        });
      }
      const uq = /^(?:constraint\s+\S+\s+)?unique\s*(?:key\s*)?\(([^)]*)\)/i.exec(c);
      if (uq && cols(uq[1]!).length === 1) {
        const col = t.cols.find((x) => x.name === cols(uq[1]!)[0]);
        if (col) col.unique = true;
      }
    }
    tables.push(t);
  }
  return tables;
}

const mType = (t: string) => t.replace(/\s+/g, "_").replace(/[^\w]/g, "") || "any";

const def: ToolDef<string, string, Opt> = {
  id: "sql-to-er-diagram",
  name: "SQL to ER Diagram",
  category: "Developer",
  template: "text",
  keywords: [
    "er diagram",
    "entity relationship",
    "sql schema diagram",
    "mermaid erdiagram",
    "dbml",
    "database diagram",
  ],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Reads CREATE TABLE statements (PostgreSQL, MySQL, SQLite, SQL Server) and writes an entity-relationship diagram as Mermaid or DBML, with keys and the links between tables.",
  options: {
    defaults: { format: "mermaid" },
    fields: [
      {
        key: "format",
        label: "Output",
        type: "segmented",
        choices: [
          ["mermaid", "Mermaid"],
          ["dbml", "DBML"],
          ["text", "Summary"],
        ],
      },
    ],
  },
  async run(sql, o) {
    if (!sql.trim()) return "";
    const tables = parseTables(sql);
    if (!tables.length) throw new ToolError("There's no CREATE TABLE statement here.");
    const rels = tables.flatMap((t) => t.cols.filter((c) => c.ref).map((c) => ({ t, c, to: c.ref! })));
    if (o.format === "dbml")
      return [
        ...tables.map(
          (t) =>
            `Table ${t.name} {\n${t.cols
              .map((c) => {
                const notes = [
                  c.pk && "pk",
                  c.unique && !c.pk && "unique",
                  c.nn && !c.pk && "not null",
                  c.ref && `ref: > ${c.ref[0]}.${c.ref[1]}`,
                ].filter(Boolean);
                return `  ${c.name} ${c.type.replace(/\s+/g, "_")}${notes.length ? ` [${notes.join(", ")}]` : ""}`;
              })
              .join("\n")}\n}`,
        ),
      ].join("\n\n");
    if (o.format === "text")
      return [
        `${tables.length} table${tables.length === 1 ? "" : "s"}, ${rels.length} relationship${rels.length === 1 ? "" : "s"}`,
        "",
        ...tables.map(
          (t) =>
            `${t.name}: ${t.cols.map((c) => `${c.name}${c.pk ? " (PK)" : ""}${c.ref ? ` → ${c.ref[0]}.${c.ref[1]}` : ""}`).join(", ")}`,
        ),
      ].join("\n");
    const lines = ["erDiagram"];
    for (const r of rels) {
      // FK side is "many", or "zero or one" when the column is unique.
      const many = r.c.unique || r.c.pk ? "|o" : "}o";
      lines.push(
        `    ${r.to[0]} ||--${many.split("").reverse().join("").replace("}", "{")} ${r.t.name} : "${r.c.name}"`,
      );
    }
    for (const t of tables)
      lines.push(
        `    ${t.name} {`,
        ...t.cols.map(
          (c) =>
            `        ${mType(c.type)} ${c.name}${c.pk ? " PK" : ""}${c.ref ? (c.pk ? ", FK" : " FK") : ""}${c.unique && !c.pk ? " UK" : ""}`,
        ),
        "    }",
      );
    return lines.join("\n");
  },
  examples: [
    {
      name: "users and orders",
      input:
        "CREATE TABLE users (\n  id SERIAL PRIMARY KEY,\n  email VARCHAR(255) NOT NULL UNIQUE\n);\nCREATE TABLE orders (\n  id INT PRIMARY KEY,\n  user_id INT NOT NULL REFERENCES users(id),\n  total NUMERIC(10, 2)\n);",
      expect:
        'erDiagram\n    users ||--o{ orders : "user_id"\n    users {\n        serial id PK\n        varchar255 email UK\n    }\n    orders {\n        int id PK\n        int user_id FK\n        numeric10_2 total\n    }',
    },
    {
      name: "edge: table-level keys in MySQL, as DBML",
      input:
        "CREATE TABLE `items` (`id` int NOT NULL, `cat` int, PRIMARY KEY (`id`), CONSTRAINT fk FOREIGN KEY (`cat`) REFERENCES `cats` (`cid`)) ENGINE=InnoDB;",
      opts: { format: "dbml" },
      expect: "Table items {\n  id int [pk]\n  cat int [ref: > cats.cid]\n}",
    },
    {
      name: "edge: summary",
      input: "create table a (id integer primary key); create table b (a_id integer references a);",
      opts: { format: "text" },
      expect: "2 tables, 1 relationship\n\na: id (PK)\nb: a_id → a.id",
    },
    { name: "invalid: no tables", input: "SELECT 1;", error: "no CREATE TABLE" },
  ],
};
export default def;
