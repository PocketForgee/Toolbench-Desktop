import type { ToolDef } from "../../core/types";

// A studio: src/studios/table/CsvStudio.tsx. Rows come from the engine page by page (crates/engine/src/data.rs).
const def: ToolDef<null, null, Record<string, never>> = {
  id: "csv-studio",
  name: "CSV Studio",
  category: "Data",
  template: "studio",
  studio: () => import("../../studios/table/CsvStudio"),
  keywords: ["csv viewer", "open big csv", "csv editor", "filter csv", "sort csv", "search csv", "tsv viewer"],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Opens CSV and TSV files of any size, even 500 MB, and scrolls through every row: sort by tapping a column, filter, search all columns, tap a row to read it whole, and save the result. Any separator and encoding (UTF-8, UTF-16, Latin-1) is read.",
  run: async () => null,
  examples: [
    {
      name: "rows 777–779 of a 1000-row file load straight from the index (engine test index_and_pages_match_a_straight_read)",
      input: null,
    },
    {
      name: "edge: a Latin-1 semicolon file reads as UTF-8 commas (engine test encodings_and_separators)",
      input: null,
    },
    {
      name: "edge: filter age ≥ 18 and city = PUNE, sort by age (engine test query_filters_sorts_and_picks_columns)",
      input: null,
    },
  ],
};
export default def;
