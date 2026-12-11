// PHASE-03 batch 5: properties of the case and line tools (fast-check, 200 runs each).
import { describe, expect, it } from "vitest";
import fc from "fast-check";
import type { RunContext, ToolDef } from "../src/core/types";
import { CASES, convert, words, type Case } from "../src/tools/_lib/case";
import { diff } from "../src/tools/_lib/diff";

const mods = import.meta.glob<{ default: ToolDef<string, string, Record<string, unknown>> }>("../src/tools/text/*.ts", {
  eager: true,
});
const tool = (id: string) => Object.values(mods).find((m) => m.default?.id === id)!.default;
const ctx = { signal: new AbortController().signal, progress: () => {}, engine: () => Promise.reject() } as RunContext;
const run = (id: string, s: string, o: Record<string, unknown> = {}) =>
  tool(id).run(s, { ...(tool(id).options?.defaults ?? {}), ...o }, ctx);

// Two letters at least: camelCase can't tell "a" + "a" from "aA".
const word = fc.stringMatching(/^[a-z]{2}[a-z0-9]{0,6}$/);
const phrase = fc.array(word, { minLength: 1, maxLength: 6 });
// Non-blank lines: a blank last line is the file's final newline, which the tools keep as such.
const lines = fc.array(fc.stringMatching(/^\S[^\r\n]{0,11}$/), { maxLength: 30 });

describe("case tools", () => {
  // Any text at all: these never merge or split words on a second pass.
  const free: Case[] = ["snake", "kebab", "dot", "path", "lower", "upper", "title", "sentence"];
  it.each(free)("%s is idempotent on any text", (c) => {
    fc.assert(
      fc.property(fc.string({ maxLength: 60 }), (s) => {
        expect(convert(convert(s, c), c)).toBe(convert(s, c));
      }),
      { numRuns: 200 },
    );
  });

  // camelCase and CONSTANT_CASE lose word edges for one-letter words ("a a" → "aA"), so real words only.
  it.each(["camel", "pascal", "constant"] as Case[])("%s is idempotent on phrases", (c) => {
    fc.assert(
      fc.property(phrase, fc.constantFrom(" ", "_", "-", ".", "/"), (ws, sep) => {
        const once = convert(ws.join(sep), c);
        expect(convert(once, c)).toBe(once);
      }),
      { numRuns: 200 },
    );
  });

  it.each(["camel", "pascal", "snake", "kebab", "constant", "dot", "path"] as Case[])(
    "%s keeps the words (lower-case letter words)",
    (c) => {
      fc.assert(
        fc.property(phrase, (ws) => {
          // Digits glue to the word before them in camel/pascal, so compare letters-only words.
          const clean = ws.map((w) => w.replace(/\d/g, "")).filter(Boolean);
          if (!clean.length) return;
          expect(words(CASES[c](clean.join(" "))).map((w) => w.toLowerCase())).toEqual(clean);
        }),
        { numRuns: 200 },
      );
    },
  );
});

describe("line tools", () => {
  it("sort-lines returns the same lines, in order", async () => {
    await fc.assert(
      fc.asyncProperty(lines, async (ls) => {
        if (!ls.length) return;
        const out = (await run("sort-lines", ls.join("\n"), { by: "alpha" })).split("\n");
        expect([...out].sort()).toEqual([...ls].sort());
        const coll = new Intl.Collator(undefined, { sensitivity: "accent" });
        for (let i = 1; i < out.length; i++) expect(coll.compare(out[i - 1]!, out[i]!)).toBeLessThanOrEqual(0);
      }),
      { numRuns: 200 },
    );
  });

  it("remove-duplicate-lines is idempotent and keeps first appearances", async () => {
    await fc.assert(
      fc.asyncProperty(lines, async (ls) => {
        const once = await run("remove-duplicate-lines", ls.join("\n"), { trim: false });
        expect(await run("remove-duplicate-lines", once, { trim: false })).toBe(once);
        expect(once ? once.split("\n") : []).toEqual([...new Set(ls)]);
      }),
      { numRuns: 200 },
    );
  });

  it("reverse-lines twice gives the text back, CRLF included", async () => {
    await fc.assert(
      fc.asyncProperty(lines, fc.constantFrom("\n", "\r\n"), async (ls, nl) => {
        const s = ls.join(nl);
        expect(await run("reverse-lines", await run("reverse-lines", s))).toBe(s);
      }),
      { numRuns: 200 },
    );
  });

  it("line-numbers then remove gives the lines back", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(fc.stringMatching(/^[a-z][a-z ]{0,10}$/), { minLength: 1, maxLength: 20 }),
        async (ls) => {
          const s = ls.join("\n");
          expect(await run("line-numbers", await run("line-numbers", s), { remove: true })).toBe(s);
        },
      ),
      { numRuns: 200 },
    );
  });

  it("shuffle-lines is a permutation", async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(fc.stringMatching(/^\S{1,8}$/), { maxLength: 30 }), async (ls) => {
        const out = await run("shuffle-lines", ls.join("\n"));
        expect(out ? out.split("\n").sort() : []).toEqual([...ls].sort());
      }),
      { numRuns: 200 },
    );
  });
});

describe("diff (Myers)", () => {
  const lcs = (a: string[], b: string[]) => {
    const t = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
    for (let i = 1; i <= a.length; i++)
      for (let j = 1; j <= b.length; j++)
        t[i]![j] = a[i - 1] === b[j - 1] ? t[i - 1]![j - 1]! + 1 : Math.max(t[i - 1]![j]!, t[i]![j - 1]!);
    return t[a.length]![b.length]!;
  };
  const seq = fc.array(fc.constantFrom("a", "b", "c", "d"), { maxLength: 25 });

  it("rebuilds both sides and keeps the longest common part", () => {
    fc.assert(
      fc.property(seq, seq, (a, b) => {
        const ops = diff(a, b);
        expect(ops.filter((o) => o.t !== "+").map((o) => o.v)).toEqual(a);
        expect(ops.filter((o) => o.t !== "-").map((o) => o.v)).toEqual(b);
        expect(ops.filter((o) => o.t === "=").length).toBe(lcs(a, b));
      }),
      { numRuns: 200 },
    );
  });
});
