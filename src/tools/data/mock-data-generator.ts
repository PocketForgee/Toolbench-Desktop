import type { ToolDef } from "../../core/types";
import { MOCK_TYPES, mockRows } from "../developer/mock-json-generator";
import sql from "../developer/sql-insert-generator";
import { int } from "../_lib/random";
import { rowsToCsv } from "./mock-csv-generator";

type Opt = { fields: string; count: number; format: "json" | "csv" | "ndjson" | "sql"; table: string };

const def: ToolDef<null, string, Opt> = {
  id: "mock-data-generator",
  name: "Mock Data Generator",
  category: "Data",
  template: "generator",
  keywords: ["mock data", "fake data generator", "test data", "dummy data", "seed data", "faker"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Realistic fake records as JSON, JSON lines, CSV or SQL INSERT statements. List the fields; types are guessed from the names or set with name:type. Emails and phones use addresses reserved for examples.",
  options: {
    defaults: { fields: "id, name, email, phone, city, active", count: 10, format: "json", table: "people" },
    fields: [
      {
        key: "fields",
        label: "Fields",
        type: "text",
        placeholder: "id, name, email",
        hint: "Types: " + MOCK_TYPES.join(", "),
      },
      { key: "count", label: "Records", type: "number", min: 1, max: 10_000 },
      {
        key: "format",
        label: "As",
        type: "segmented",
        choices: [
          ["json", "JSON"],
          ["ndjson", "JSON lines"],
          ["csv", "CSV"],
          ["sql", "SQL"],
        ],
      },
      { key: "table", label: "Table", type: "text", when: (o) => o.format === "sql" },
    ],
  },
  async run(_, o, ctx) {
    const rows = mockRows(o.fields, int(o.count, 1, 10_000, 10));
    if (o.format === "csv") return rowsToCsv(rows);
    if (o.format === "ndjson") return rows.map((r) => JSON.stringify(r)).join("\n");
    if (o.format === "sql")
      return sql.run(
        null,
        { data: rowsToCsv(rows), table: o.table || "people", dialect: "postgres", batch: "one", types: true },
        ctx,
      );
    return JSON.stringify(rows, null, 2);
  },
  examples: [
    {
      name: "JSON people",
      input: null,
      expect: (s) => JSON.parse(s).length === 10 && typeof JSON.parse(s)[0].active === "boolean",
    },
    {
      name: "edge: SQL",
      input: null,
      opts: { fields: "id, name", count: 2, format: "sql", table: "t" },
      expect: (s) => /^INSERT INTO "t" \("id", "name"\) VALUES\n {2}\(1, '.+'\),\n {2}\(2, '.+'\);$/.test(s),
    },
    { name: "invalid: no fields", input: null, opts: { fields: "," }, error: "at least one field" },
  ],
};
export default def;
