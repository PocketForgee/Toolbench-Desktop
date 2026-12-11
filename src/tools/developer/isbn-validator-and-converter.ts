import { ToolError, type Stat, type ToolDef } from "../../core/types";

const check10 = (d9: string) => {
  const s = [...d9].reduce((a, c, i) => a + Number(c) * (10 - i), 0);
  const r = (11 - (s % 11)) % 11;
  return r === 10 ? "X" : String(r);
};
const check13 = (d12: string) =>
  String((10 - ([...d12].reduce((a, c, i) => a + Number(c) * (i % 2 ? 3 : 1), 0) % 10)) % 10);

const def: ToolDef<string, Stat[]> = {
  id: "isbn-validator-and-converter",
  name: "ISBN Validator & Converter",
  category: "Developer",
  template: "converter",
  keywords: ["isbn", "isbn 10 to 13", "isbn 13 to 10", "book number", "isbn check digit", "ean 13"],
  io: { in: "text", out: "none" },
  platforms: ["windows", "android"],
  about: "Checks an ISBN-10 or ISBN-13 and converts between them. Books with a 979 prefix have no ISBN-10.",
  async run(text) {
    const s = text
      .replace(/^ISBN(-1[03])?[:\s]*/i, "")
      .replace(/[\s-]/g, "")
      .toUpperCase();
    if (!s) return [];
    let body: string; // the 9 digits shared by both forms, or 12 for 979
    let ok: boolean, given: string;
    if (/^\d{9}[\dX]$/.test(s)) {
      body = "978" + s.slice(0, 9);
      ok = check10(s.slice(0, 9)) === s[9];
      given = `${s[9]}, should be ${check10(s.slice(0, 9))}`;
    } else if (/^97[89]\d{10}$/.test(s)) {
      body = s.slice(0, 12);
      ok = check13(body) === s[12];
      given = `${s[12]}, should be ${check13(body)}`;
    } else throw new ToolError("An ISBN has 10 digits (the last may be X) or 13 starting with 978 or 979.");
    const isbn13 = body + check13(body);
    const isbn10 = body.startsWith("978") ? body.slice(3) + check10(body.slice(3)) : null;
    return [
      { label: "Check digit", value: ok ? "Correct" : `Wrong: ${given}` },
      { label: "ISBN-13", value: isbn13 },
      { label: "ISBN-10", value: isbn10 ?? "none (979 books have no ISBN-10)" },
      { label: "Barcode (EAN-13)", value: isbn13 },
    ];
  },
  examples: [
    {
      name: "ISBN-10 to 13",
      input: "0-306-40615-2",
      expect: (o) => o[0]!.value === "Correct" && o[1]!.value === "9780306406157",
    },
    { name: "edge: X check digit", input: "ISBN 978-0-8044-2957-3", expect: (o) => o[2]!.value === "080442957X" },
    { name: "edge: a typo", input: "9780306406158", expect: (o) => o[0]!.value === "Wrong: 8, should be 7" },
    { name: "invalid: too short", input: "12345", error: "10 digits" },
  ],
};
export default def;
