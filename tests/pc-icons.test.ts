// The Windows icons (src/design/pcIcons.ts): every tool has a drawing, and no two tools of a group share one.
import { expect, test } from "vitest";
import { catalog } from "../src/core/catalog";
import { drawingOf, known } from "../src/design/pcIcons";

const tools = catalog.tools.filter((t) => t.platforms.includes("windows"));

test("every Windows tool has a drawing that exists", () => {
  expect(tools.length).toBeGreaterThan(900);
  expect(tools.filter((t) => !drawingOf(t) || !known(drawingOf(t)!)).map((t) => t.id)).toEqual([]);
});

test("tools of one group never look the same", () => {
  const seen = new Map<string, string>();
  const same: string[] = [];
  for (const t of tools) {
    const k = `${t.category} ${drawingOf(t)}`;
    if (seen.has(k)) same.push(`${seen.get(k)} = ${t.id}`);
    seen.set(k, t.id);
  }
  expect(same).toEqual([]);
});
