/// <reference types="node" />
// Keeps src/core/keywords.json in step with the built ToolDefs, and checks the phase gate:
// search finds every built tool by its name and by at least one of its keywords.
import { readFileSync, writeFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { androidTools } from "../src/core/catalog";
import { search } from "../src/core/search";
import type { ToolDef } from "../src/core/types";

const mods = import.meta.glob<{ default: ToolDef }>(["../src/tools/*/*.ts", "!../src/tools/_lib/**"], { eager: true });
const defs = Object.values(mods).map((m) => m.default);
const FILE = new URL("../src/core/keywords.json", import.meta.url);
const BLURBS = new URL("../src/core/blurbs.json", import.meta.url);

/** The first sentence of a tool's about, cut at a word near 70 characters: the one line under its name in lists. */
export function blurb(about: string) {
  const first = about.split(/(?<=[.!?])\s/)[0]!.replace(/[.!]$/, "");
  if (first.length <= 72) return first;
  return first.slice(0, 70).replace(/[\s,;:(]+\S*$/, "") + "…";
}

describe("keyword index", () => {
  it("blurbs match the ToolDefs", () => {
    const want = Object.fromEntries(
      [...defs].sort((a, b) => a.id.localeCompare(b.id)).map((d) => [d.id, blurb(d.about ?? "")]),
    );
    const text = JSON.stringify(want, null, 1) + "\n";
    let have = "";
    try {
      have = readFileSync(BLURBS, "utf8");
    } catch {
      /* first run */
    }
    if (have !== text) {
      if (process.env.CI) expect.fail("src/core/blurbs.json is stale: run pnpm test locally and commit it");
      writeFileSync(BLURBS, text);
    }
  });

  it("matches the ToolDefs (rewritten locally, checked in CI)", () => {
    const want = Object.fromEntries(
      defs
        .sort((a, b) => a.id.localeCompare(b.id))
        .map((d) => [d.id, [...new Set(d.keywords.map((k) => k.toLowerCase()))]]),
    );
    const text = JSON.stringify(want, null, 1) + "\n";
    if (readFileSync(FILE, "utf8") !== text) {
      if (process.env.CI) expect.fail("src/core/keywords.json is stale: run pnpm test locally and commit it");
      writeFileSync(FILE, text);
    }
  });
});

// Straight from the ToolDefs, so a stale keywords.json can't fail the first run.
beforeAll(() => {
  const byDef = new Map(defs.map((x) => [x.id, x.keywords.map((k) => k.toLowerCase())]));
  for (const t of androidTools) t.keywords = byDef.get(t.id);
});

describe.each(defs.filter((d) => d.platforms.includes("android")).map((d) => [d.id, d] as const))(
  "search finds %s",
  (id, d) => {
    it("by its name (top 3)", () => {
      expect(search(androidTools, d.name, 3).map((t) => t.id)).toContain(id);
    });
    it("by at least one keyword (top 50)", () => {
      expect(
        d.keywords.some((k) => search(androidTools, k, 50).some((t) => t.id === id)),
        d.keywords.join(", "),
      ).toBe(true);
    });
  },
);
