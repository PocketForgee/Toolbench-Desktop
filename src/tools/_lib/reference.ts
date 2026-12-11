// Reference tools: a table of rows, filtered by what the user types (every word must match somewhere).
import type { ToolDef } from "../../core/types";

export function filterRows<R extends string[]>(rows: R[], query: string): R[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return rows;
  return rows.filter((r) => {
    const hay = r.join(" ").toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}

/** Rows as aligned columns; the last column wraps freely. */
export function table(rows: string[][], head?: string[]): string {
  const all = head ? [head, ...rows] : rows;
  const cols = Math.max(...all.map((r) => r.length));
  const w = Array.from({ length: cols - 1 }, (_, i) => Math.max(...all.map((r) => [...(r[i] ?? "")].length)));
  return all
    .map((r) =>
      r
        .map((c, i) => (i < cols - 1 ? c + " ".repeat(w[i]! - [...c].length) : c))
        .join("  ")
        .trimEnd(),
    )
    .join("\n");
}

export function referenceTool(t: {
  id: string;
  name: string;
  keywords: string[];
  about: string;
  head?: string[];
  rows: string[][];
  examples: ToolDef<string, string>["examples"];
  /** Group rows under a heading row (its first cell), shown when nothing is filtered. */
  grouped?: boolean;
}): ToolDef<string, string> {
  return {
    id: t.id,
    name: t.name,
    category: "Developer",
    template: "text",
    keywords: t.keywords,
    io: { in: "text", out: "text" },
    platforms: ["windows", "android"],
    about: t.about,
    async run(q) {
      const hits = filterRows(t.rows, q);
      if (!hits.length) return `Nothing matches “${q.trim().slice(0, 40)}”.`;
      return table(hits, t.head);
    },
    examples: t.examples,
  };
}
