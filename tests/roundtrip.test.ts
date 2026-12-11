// Every encode/decode pair among the tools round-trips (PHASE-03 batch 1), through the tools' own run().
import { describe, expect, it } from "vitest";
import fc from "fast-check";
import type { RunContext, ToolDef } from "../src/core/types";

const mods = import.meta.glob<{ default: ToolDef<string, string, Record<string, unknown>> }>(
  "../src/tools/developer/*.ts",
  {
    eager: true,
  },
);
const tool = (id: string) => Object.values(mods).find((m) => m.default.id === id)!.default;
const ctx = { signal: new AbortController().signal, progress: () => {}, engine: () => Promise.reject() } as RunContext;
const run = (id: string, s: string, opts: Record<string, unknown> = {}) =>
  tool(id).run(s, { ...(tool(id).options?.defaults ?? {}), ...opts }, ctx);

const text = fc.string({ unit: "grapheme", maxLength: 120 });
const pairs: [string, (s: string) => Promise<string>, fc.Arbitrary<string>][] = [
  ["base64", async (s) => run("base64-decoder", await run("base64-encoder", s)), text],
  [
    "base64 url-safe, wrapped",
    async (s) => run("base64-decoder", await run("base64-encoder", s, { variant: "url", wrap: true })),
    text,
  ],
  ["url value", async (s) => run("url-decoder", await run("url-encoder", s)), text],
  ["url value, + spaces", async (s) => run("url-decoder", await run("url-encoder", s, { plus: true })), text],
  ["html", async (s) => run("html-decoder", await run("html-encoder", s)), text],
  ["html all", async (s) => run("html-decoder", await run("html-encoder", s, { all: true })), text],
  ["hex", async (s) => run("hex-decoder", await run("hex-encoder", s, { sep: "colon" })), text],
  ["binary", async (s) => run("text-binary", await run("text-binary", s), { mode: "decode" }), text],
  ["octal", async (s) => run("text-octal", await run("text-octal", s), { mode: "decode" }), text],
  ["codes", async (s) => run("text-ascii-codes", await run("text-ascii-codes", s), { mode: "decode" }), text],
  [
    "code points",
    async (s) => run("text-unicode-code-points", await run("text-unicode-code-points", s), { mode: "decode" }),
    text,
  ],
  ["base32", async (s) => run("base32-encode-decode", await run("base32-encode-decode", s), { mode: "decode" }), text],
  ["rot13 twice", async (s) => run("rot13", await run("rot13", s)), text],
  ["rot47 twice", async (s) => run("rot13", await run("rot13", s, { kind: "rot47" }), { kind: "rot47" }), text],
  [
    "punycode domain",
    async (s) =>
      run("punycode-idn-converter", await run("punycode-idn-converter", s, { mode: "encode" }), { mode: "decode" }),
    fc.stringMatching(/^[a-z0-9äöüéßçñ例え]{1,20}(\.[a-z]{2,6})?$/),
  ],
  [
    "morse",
    async (s) =>
      run("morse-code-translator", await run("morse-code-translator", s, { mode: "encode" }), { mode: "decode" }),
    fc.stringMatching(/^[A-Z0-9]{1,8}( [A-Z0-9.,?/@-]{1,8}){0,4}$/),
  ],
];
for (const style of ["u4", "ubrace", "python"])
  for (const all of [false, true])
    pairs.push([
      `unicode escape ${style}${all ? " all" : ""}`,
      async (s) =>
        run("unicode-escape-converter", await run("unicode-escape-converter", s, { style, all }), { mode: "decode" }),
      text.filter((s) => !s.includes("\\")),
    ]);
for (const lang of ["java", "python", "c", "js", "json"])
  for (const ascii of [false, true])
    pairs.push([
      `string literal ${lang}${ascii ? " ascii" : ""}`,
      async (s) =>
        run(
          "string-literal-escaper-java-python-c",
          await run("string-literal-escaper-java-python-c", s, { lang, ascii }),
          { mode: "unescape" },
        ),
      text,
    ]);

describe("round trips through the tools (200 runs each)", () => {
  it.each(pairs.map(([n, f, a]) => [n, f, a] as const))("%s", async (_, f, arb) => {
    await fc.assert(
      fc.asyncProperty(arb, async (s) => {
        expect(await f(s)).toBe(s);
      }),
      { numRuns: 200 },
    );
  });
});
