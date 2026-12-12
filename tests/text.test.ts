// PHASE-03 batch 5: properties of the case and line tools (fast-check, 200 runs each).
import { describe, expect, it } from "vitest";
import fc from "fast-check";
import type { RunContext, ToolDef } from "../src/core/types";
import { CASES, convert, words, type Case } from "../src/tools/_lib/case";
import { diff } from "../src/tools/_lib/diff";
import { flip, plain, STYLES, stylize, type StyleId } from "../src/tools/_lib/fancy";
import { open, seal } from "../src/tools/_lib/seal";
import braille from "../src/tools/text/braille-translator";
import nodeSemver from "semver";
import { parseV4, rangeToCidrs } from "../src/tools/_lib/ip";
import chmod from "../src/tools/developer/chmod-calculator";
import isbn from "../src/tools/developer/isbn-validator-and-converter";
import {
  compare as compareV,
  parse as parseV,
  parseRange,
  satisfies as semverSatisfies,
} from "../src/tools/_lib/semver";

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

describe("fancy text", () => {
  const ascii = fc.string({ unit: fc.integer({ min: 32, max: 126 }).map((c) => String.fromCharCode(c)) });
  const alnum = fc.string({
    unit: fc.constantFrom(..."abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 "),
  });

  it("upside down twice gives the text back", () => {
    fc.assert(
      fc.property(ascii, (s) => {
        expect(flip(flip(s))).toBe(s);
      }),
    );
  });

  it("every style turns back into plain text", () => {
    const keepCase = (Object.keys(STYLES) as StyleId[]).filter((s) => s !== "blackBubble" && s !== "squares");
    fc.assert(
      fc.property(alnum, fc.constantFrom(...keepCase), (s, style) => {
        expect(plain(stylize(s, style))).toBe(s);
      }),
    );
    fc.assert(
      fc.property(alnum, fc.constantFrom<StyleId>("blackBubble", "squares"), (s, style) => {
        expect(plain(stylize(s, style))).toBe(s.toUpperCase());
      }),
    );
  });
});

describe("braille", () => {
  it("round-trips letters, numbers and punctuation", async () => {
    const text = fc.string({ unit: fc.constantFrom(..."abcxyzABQZ0159 ,.?!-'") }).map((s) => s.replace(/\s+/g, " "));
    await fc.assert(
      fc.asyncProperty(text, async (s) => {
        const b = await braille.run(s, { to: "braille" }, ctx);
        expect(await braille.run(b, { to: "text" }, ctx)).toBe(s);
      }),
    );
  });
});

describe("encrypt and decrypt text", () => {
  it("opens what it locks, and only with the same password", async () => {
    await fc.assert(
      fc.asyncProperty(fc.string({ unit: "grapheme", minLength: 1 }), fc.string({ minLength: 1 }), async (s, pw) => {
        const locked = await seal(s, pw);
        expect(await open(locked, pw)).toBe(s);
        await expect(open(locked, pw + "x")).rejects.toThrow(/Wrong password/);
      }),
      { numRuns: 8 },
    );
  }, 30_000);
});

describe("semver ranges match npm's node-semver", () => {
  const num = fc.integer({ min: 0, max: 3 });
  const pre = fc.option(fc.constantFrom("alpha", "beta.1", "rc.2", "0"), { nil: undefined });
  const ver = fc.tuple(num, num, num, pre).map(([a, b, c, p]) => `${a}.${b}.${c}${p ? "-" + p : ""}`);
  const part = fc.oneof(
    ver,
    fc.tuple(num, num).map(([a, b]) => `${a}.${b}`),
    num.map(String),
    fc.tuple(num, fc.constantFrom("x", "*")).map(([a, x]) => `${a}.${x}`),
  );
  const cmp = fc.tuple(fc.constantFrom("", "^", "~", ">=", "<=", ">", "<", "="), part).map(([o, p]) => o + p);
  const range = fc.oneof(
    fc.array(cmp, { minLength: 1, maxLength: 2 }).map((a) => a.join(" ")),
    fc.tuple(cmp, cmp).map(([a, b]) => `${a} || ${b}`),
    fc.tuple(part, part).map(([a, b]) => `${a} - ${b}`),
  );

  it("satisfies() agrees on random ranges and versions", () => {
    fc.assert(
      fc.property(range, ver, (r, v) => {
        expect(semverSatisfies(parseV(v), parseRange(r)), `${v} in ${r}`).toBe(nodeSemver.satisfies(v, r));
      }),
      { numRuns: 3000 },
    );
  });

  it("compare() agrees", () => {
    fc.assert(
      fc.property(ver, ver, (a, b) => {
        expect(compareV(parseV(a), parseV(b))).toBe(nodeSemver.compare(a, b));
      }),
    );
  });
});

describe("network and ID tools", () => {
  it("range to CIDR covers the range exactly with aligned blocks", () => {
    const ip = fc.integer({ min: 0, max: 2 ** 32 - 1 });
    fc.assert(
      fc.property(ip, ip, (a, b) => {
        const [lo, hi] = a <= b ? [a, b] : [b, a];
        let cur = lo;
        for (const c of rangeToCidrs(lo, hi)) {
          const [addr, p] = c.split("/");
          const size = 2 ** (32 - Number(p));
          expect(parseV4(addr!)).toBe(cur);
          expect(cur % size).toBe(0);
          cur += size;
        }
        expect(cur).toBe(hi + 1);
      }),
    );
  });

  it("chmod octal survives the trip through symbolic", async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 0, max: 0o7777 }), async (bits) => {
        const oct = bits.toString(8).padStart(3, "0");
        const a = await chmod.run(oct, {}, ctx);
        const b = await chmod.run(a[1]!.value, {}, ctx);
        expect(b[0]!.value.padStart(4, "0")).toBe(oct.padStart(4, "0"));
      }),
    );
  });

  it("ISBN-10 → 13 → 10 gives the same number", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.string({ unit: fc.constantFrom(..."0123456789"), minLength: 9, maxLength: 9 }),
        async (d9) => {
          const s = [...d9].reduce((x, c, i) => x + Number(c) * (10 - i), 0);
          const r = (11 - (s % 11)) % 11;
          const isbn10 = d9 + (r === 10 ? "X" : String(r));
          const a = await isbn.run(isbn10, {}, ctx);
          expect(a[0]!.value).toBe("Correct");
          const b = await isbn.run(a[1]!.value, {}, ctx);
          expect(b[2]!.value).toBe(isbn10);
        },
      ),
    );
  });
});

describe("batch 10: transliteration and markdown", () => {
  const cons = [..."कखगघङचछजझञटठडढणतथदधनपफबभमयरलवशषसहळ", "क़", "ज़", "फ़", "ड़", "ढ़"].map((c) => c.normalize("NFC"));
  const matras = ["", "्", ..."ािीुूेैोौृॄॢॣॅॉ"];
  const vowels = [..."अआइईउऊएऐओऔऋॠऌॡऍऑ"];
  const signs = ["", "", "ं", "ः", "ँ"];
  const syllable = fc.oneof(
    fc
      .tuple(fc.constantFrom(...cons), fc.constantFrom(...matras), fc.constantFrom(...signs))
      .map(([c, m, s]) => c + m + (m === "्" ? "" : s)),
    fc.tuple(fc.constantFrom(...vowels), fc.constantFrom(...signs)).map(([v, s]) => v + s),
  );
  const text = fc
    .array(fc.oneof(syllable, syllable, syllable, fc.constant(" ")), { maxLength: 30 })
    .map((a) => a.join(""));

  it.each(["iso", "iast"] as const)("Devanagari → %s → Devanagari is exact (fast-check)", async (scheme) => {
    const { toDevanagari, toLatin } = await import("../src/tools/_lib/devanagari");
    fc.assert(
      fc.property(text, (s) => {
        expect(toDevanagari(toLatin(s, scheme), scheme)).toBe(s);
      }),
      { numRuns: 2000 },
    );
  });

  it("Hindi style reads back the way it was written", async () => {
    const { toDevanagari, toLatin } = await import("../src/tools/_lib/devanagari");
    for (const w of ["नमस्ते", "भारत", "कमल", "कृष्ण", "हिंदी", "किताब", "दिल्ली"])
      expect(toDevanagari(toLatin(w, "iso", true), "iso", true)).toBe(w);
  });

  it("Markdown → HTML → Markdown keeps simple documents (fast-check)", async () => {
    const md = (await import("../src/tools/text/markdown-to-html")).default;
    const back = (await import("../src/tools/text/html-to-markdown")).default;
    const word = fc.stringMatching(/^[a-z]{1,8}$/);
    const words = fc.array(word, { minLength: 1, maxLength: 6 }).map((w) => w.join(" "));
    const block = fc.oneof(
      words,
      fc.tuple(fc.integer({ min: 1, max: 6 }), words).map(([n, w]) => `${"#".repeat(n)} ${w}`),
      fc.array(words, { minLength: 1, maxLength: 4 }).map((l) => l.map((x) => `- ${x}`).join("\n")),
      words.map((w) => `**${w}** and *${w}*`),
    );
    await fc.assert(
      fc.asyncProperty(fc.array(block, { minLength: 1, maxLength: 5 }), async (blocks) => {
        // Two lists in a row would merge into one in Markdown itself, so keep them apart.
        const doc = blocks.filter((b, i) => !(b.startsWith("- ") && blocks[i - 1]?.startsWith("- "))).join("\n\n");
        const html = await md.run(doc, { ...md.options!.defaults, ids: false }, ctx);
        expect(await back.run(html, back.options!.defaults, ctx)).toBe(doc);
      }),
      { numRuns: 200 },
    );
  });
});
