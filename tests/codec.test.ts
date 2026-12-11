// Reference vectors (RFC 4648 §10, RFC 3492 §7.1) and round-trip properties for src/tools/_lib/codec.ts.
import { describe, expect, it } from "vitest";
import fc from "fast-check";
import * as c from "../src/tools/_lib/codec";

const bytes = fc.uint8Array({ maxLength: 300 });
const text = fc.string({ unit: "grapheme", maxLength: 200 });

describe("RFC 4648 vectors", () => {
  const v: [string, string, string, string][] = [
    ["", "", "", ""],
    ["f", "Zg==", "MY======", "66"],
    ["fo", "Zm8=", "MZXQ====", "666f"],
    ["foo", "Zm9v", "MZXW6===", "666f6f"],
    ["foob", "Zm9vYg==", "MZXW6YQ=", "666f6f62"],
    ["fooba", "Zm9vYmE=", "MZXW6YTB", "666f6f6261"],
    ["foobar", "Zm9vYmFy", "MZXW6YTBOI======", "666f6f626172"],
  ];
  it.each(v)("%j", (plain, b64, b32, hex) => {
    expect(c.base64Encode(c.utf8(plain))).toBe(b64);
    expect(c.base32Encode(c.utf8(plain))).toBe(b32);
    expect(c.hexEncode(c.utf8(plain))).toBe(hex);
  });
  it("url-safe Base64 drops padding and swaps + /", () => {
    expect(c.base64Encode(new Uint8Array([251, 255]), true)).toBe("-_8");
    expect([...c.base64Decode("-_8")]).toEqual([251, 255]);
  });
});

describe("RFC 3492 punycode", () => {
  const v: [string, string][] = [
    ["bücher", "bcher-kva"],
    ["münchen", "mnchen-3ya"],
    ["他们为什么不说中文", "ihqwcrb4cv8a8dqg056pqjye"],
    ["ليهمابتكلموشعربي؟", "egbpdaj6bu4bxfgehfvwxn"],
    ["Pročprostěnemluvíčesky", "Proprostnemluvesky-uyb24dma41a"],
    ["abc", "abc-"],
  ];
  it.each(v)("%s", (u, p) => {
    expect(c.punyEncode(u)).toBe(p);
    expect(c.punyDecode(p)).toBe(u);
  });
  it("domains go both ways", () => {
    expect(c.toAsciiDomain("münchen.de")).toBe("xn--mnchen-3ya.de");
    expect(c.toUnicodeDomain("xn--mnchen-3ya.de")).toBe("münchen.de");
    expect(c.toAsciiDomain("user@bücher.example")).toBe("user@xn--bcher-kva.example");
  });
});

describe("round trips (fast-check, 200 runs each)", () => {
  const rt = (name: string, arb: fc.Arbitrary<Uint8Array>, f: (b: Uint8Array) => Uint8Array) =>
    it(name, () =>
      fc.assert(
        fc.property(arb, (b) => {
          expect([...f(b)]).toEqual([...b]);
        }),
        { numRuns: 200 },
      ),
    );
  rt("base64", bytes, (b) => c.base64Decode(c.base64Encode(b)));
  rt("base64 url-safe", bytes, (b) => c.base64Decode(c.base64Encode(b, true)));
  rt("base32", bytes, (b) => c.base32Decode(c.base32Encode(b)));
  rt("hex", bytes, (b) => c.hexDecode(c.hexEncode(b, " ", true)));
  rt("binary", bytes, (b) => c.radixDecode(c.radixEncode(b, 2), 2));
  rt("octal", bytes, (b) => c.radixDecode(c.radixEncode(b, 8), 8));

  const prop = (name: string, f: (s: string) => string) =>
    it(name, () =>
      fc.assert(
        fc.property(text, (s) => {
          expect(f(s)).toBe(s);
        }),
        { numRuns: 200 },
      ),
    );
  prop("utf-8", (s) => c.fromUtf8(c.utf8(s)));
  prop("code points", (s) => c.fromCodePoints(c.codePoints(s)));
  prop("html", (s) => c.htmlDecode(c.htmlEncode(s)));
  prop("html all", (s) => c.htmlDecode(c.htmlEncode(s, true)));
  prop("punycode", (s) => c.punyDecode(c.punyEncode(s)));
});

describe("html entities", () => {
  it("decodes named and numeric, keeps unknown names", () => {
    expect(c.htmlDecode("&lt;a&gt; &amp;amp; &eacute; &#233; &#xE9; &#x1F600; &bogus;")).toBe(
      "<a> &amp; é é é 😀 &bogus;",
    );
  });
});
