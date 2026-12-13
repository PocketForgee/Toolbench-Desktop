import type { ToolDef } from "../../core/types";

// A studio: src/studios/table/ParquetViewer.tsx. The engine reads Parquet (crate parquet, no Arrow) into a CSV.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "parquet-viewer",
  name: "Parquet Viewer",
  category: "Data",
  template: "studio",
  studio: () => import("../../studios/table/ParquetViewer"),
  keywords: ["parquet", "open parquet", "parquet to csv", "data lake file", "pandas parquet", "view parquet"],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Opens Parquet files (from pandas, Spark, Polars or DuckDB; Snappy, Gzip, LZ4 or Zstd) and shows the columns with their types and every row, with sort, filter and search. Save the table as CSV.",
  run: async () => null,
  examples: [
    {
      name: "an id and a nullable text column read back as CSV, with types (engine test parquet_reads_to_csv)",
      input: null,
    },
    { name: "edge: a null comes out as an empty cell", input: null },
    { name: "invalid: a file that isn't Parquet says so (engine test)", input: null },
  ],
};
export default def;
