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

describe("batch 11: certificates, SVG paths and regex", () => {
  it("a self-signed certificate reads back with its names, key and validity", async () => {
    const { makeSelfSigned, decodeCert } = await import("../src/tools/security/certificate-pem-and-csr-tool");
    for (const key of ["ec", "rsa2048"] as const) {
      const now = new Date(Date.UTC(2026, 0, 1));
      const c = await makeSelfSigned(["example.com", "10.0.0.5"], { key, org: "Ex", country: "IN", days: 30 }, now);
      const lines = await decodeCert(c.der, now.getTime());
      expect(lines).toContain("Subject: C=IN, O=Ex, CN=example.com");
      expect(lines.find((l) => l.startsWith("Issuer:"))).toMatch(/self-signed/);
      expect(lines).toContain("Names (SAN): DNS:example.com, IP:10.0.0.5");
      expect(lines.find((l) => l.startsWith("Valid:"))).toMatch(/30 days left/);
      expect(lines.find((l) => l.startsWith("Key:"))).toBe(key === "ec" ? "Key: EC P-256" : "Key: RSA 2048 bits");
      // The signature verifies with the certificate's own public key.
      const { readDer } = await import("../src/tools/_lib/asn1");
      const cert = readDer(c.der);
      const spki = cert.kids[0]!.kids[6]!.raw;
      const alg =
        key === "ec" ? { name: "ECDSA", namedCurve: "P-256" } : { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" };
      const pub = await crypto.subtle.importKey("spki", new Uint8Array(spki), alg, false, ["verify"]);
      let sig = cert.kids[2]!.v.subarray(1);
      if (key === "ec") {
        const rs = readDer(sig).kids.map((k) => {
          const b = k.v[0] === 0 ? k.v.subarray(1) : k.v;
          const o = new Uint8Array(32);
          o.set(b, 32 - b.length);
          return o;
        });
        sig = new Uint8Array([...rs[0]!, ...rs[1]!]);
      }
      const ok = await crypto.subtle.verify(
        key === "ec" ? { name: "ECDSA", hash: "SHA-256" } : alg,
        pub,
        new Uint8Array(sig),
        new Uint8Array(cert.kids[0]!.raw),
      );
      expect(ok).toBe(true);
    }
  });

  it("minified path data keeps the same numbers", async () => {
    const { minifyPath, pathTokens } = await import("../src/tools/design/svg-optimizer");
    const nums = (d: string) =>
      pathTokens(d)
        .filter((t) => !/[a-z]/i.test(t))
        .map(Number);
    fc.assert(
      fc.property(
        fc.array(
          fc.tuple(
            fc.constantFrom("M", "l", "C", "a"),
            fc.array(fc.integer({ min: -9999, max: 9999 }), { minLength: 7, maxLength: 7 }),
          ),
          { minLength: 1, maxLength: 12 },
        ),
        (cmds) => {
          const d = cmds
            .map(([c, n]) =>
              c === "a"
                ? `a${n[0]} ${n[1]} ${n[2]} ${Math.abs(n[3]!) % 2} ${Math.abs(n[4]!) % 2} ${n[5]} ${n[6]}`
                : `${c}${n
                    .slice(0, c === "C" ? 6 : 2)
                    .map((x) => x / 100)
                    .join(" ")}`,
            )
            .join(" ");
          expect(nums(minifyPath(d, 2))).toEqual(nums(d));
        },
      ),
      { numRuns: 500 },
    );
  });

  it("the regex parser accepts what JavaScript accepts", async () => {
    const { parseRegex, railroad } = await import("../src/tools/developer/regex-visualizer");
    for (const src of [
      "^a+?b{2,}$",
      "(?<y>\\d{4})-(?<m>\\d\\d)",
      "[^\\s\\]a-z-]+",
      "(?:a|b|)*",
      "\\u{1F600}\\x41\\p{L}",
      "(?<=\\$)\\d+(?!px)",
      "a{,2}",
      "[\\d-x]",
    ])
      expect(railroad(parseRegex(src))).toMatch(/^<svg/);
  });
});
