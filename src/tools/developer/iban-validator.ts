import { ToolError, type Stat, type ToolDef } from "../../core/types";

// IBAN lengths by country, from the SWIFT IBAN Registry.
const LEN: Record<string, [string, number]> = {
  AD: ["Andorra", 24],
  AE: ["United Arab Emirates", 23],
  AL: ["Albania", 28],
  AT: ["Austria", 20],
  AZ: ["Azerbaijan", 28],
  BA: ["Bosnia and Herzegovina", 20],
  BE: ["Belgium", 16],
  BG: ["Bulgaria", 22],
  BH: ["Bahrain", 22],
  BR: ["Brazil", 29],
  BY: ["Belarus", 28],
  CH: ["Switzerland", 21],
  CR: ["Costa Rica", 22],
  CY: ["Cyprus", 28],
  CZ: ["Czechia", 24],
  DE: ["Germany", 22],
  DK: ["Denmark", 18],
  DO: ["Dominican Republic", 28],
  EE: ["Estonia", 20],
  EG: ["Egypt", 29],
  ES: ["Spain", 24],
  FI: ["Finland", 18],
  FO: ["Faroe Islands", 18],
  FR: ["France", 27],
  GB: ["United Kingdom", 22],
  GE: ["Georgia", 22],
  GI: ["Gibraltar", 23],
  GL: ["Greenland", 18],
  GR: ["Greece", 27],
  GT: ["Guatemala", 28],
  HR: ["Croatia", 21],
  HU: ["Hungary", 28],
  IE: ["Ireland", 22],
  IL: ["Israel", 23],
  IQ: ["Iraq", 23],
  IS: ["Iceland", 26],
  IT: ["Italy", 27],
  JO: ["Jordan", 30],
  KW: ["Kuwait", 30],
  KZ: ["Kazakhstan", 20],
  LB: ["Lebanon", 28],
  LC: ["Saint Lucia", 32],
  LI: ["Liechtenstein", 21],
  LT: ["Lithuania", 20],
  LU: ["Luxembourg", 20],
  LV: ["Latvia", 21],
  MC: ["Monaco", 27],
  MD: ["Moldova", 24],
  ME: ["Montenegro", 22],
  MK: ["North Macedonia", 19],
  MR: ["Mauritania", 27],
  MT: ["Malta", 31],
  MU: ["Mauritius", 30],
  NL: ["Netherlands", 18],
  NO: ["Norway", 15],
  PK: ["Pakistan", 24],
  PL: ["Poland", 28],
  PS: ["Palestine", 29],
  PT: ["Portugal", 25],
  QA: ["Qatar", 29],
  RO: ["Romania", 24],
  RS: ["Serbia", 22],
  SA: ["Saudi Arabia", 24],
  SC: ["Seychelles", 31],
  SE: ["Sweden", 24],
  SI: ["Slovenia", 19],
  SK: ["Slovakia", 24],
  SM: ["San Marino", 27],
  ST: ["São Tomé and Príncipe", 25],
  SV: ["El Salvador", 28],
  TL: ["Timor-Leste", 23],
  TN: ["Tunisia", 24],
  TR: ["Türkiye", 26],
  UA: ["Ukraine", 29],
  VA: ["Vatican City", 22],
  VG: ["British Virgin Islands", 24],
  XK: ["Kosovo", 20],
};

/** ISO 13616 / ISO 7064 mod 97-10: move the first four to the end, letters to 10–35, the number mod 97 is 1. */
function mod97(iban: string) {
  const digits = (iban.slice(4) + iban.slice(0, 4)).replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
  let r = 0;
  for (let i = 0; i < digits.length; i += 7) r = Number(String(r) + digits.slice(i, i + 7)) % 97;
  return r;
}

const def: ToolDef<string, Stat[]> = {
  id: "iban-validator",
  name: "IBAN Validator",
  category: "Developer",
  template: "text",
  keywords: ["iban", "iban check", "bank account number", "sepa", "validate iban", "iban format"],
  io: { in: "text", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Checks an IBAN's length for its country and its two check digits (mod 97), so a mistyped account number is caught before you pay. It can't tell whether the account exists.",
  async run(text) {
    const s = text
      .replace(/^IBAN[:\s]*/i, "")
      .replace(/[\s-]/g, "")
      .toUpperCase();
    if (!s) return [];
    if (!/^[A-Z]{2}\d{2}[A-Z0-9]{1,30}$/.test(s))
      throw new ToolError("An IBAN starts with two letters and two digits (like DE89…), then letters and digits.");
    const cc = s.slice(0, 2);
    const known = LEN[cc];
    const lengthOk = known ? s.length === known[1] : true;
    const sumOk = mod97(s) === 1;
    const valid = lengthOk && sumOk;
    const fix = String(98 - mod97(s.slice(0, 2) + "00" + s.slice(4))).padStart(2, "0");
    return [
      {
        label: "Result",
        value: valid ? (known ? "Valid" : "Check digits pass (country length unknown)") : "Not valid",
      },
      { label: "Country", value: known ? known[0] : `${cc} (not in the IBAN registry list)` },
      { label: "Length", value: known ? `${s.length} of ${known[1]}${lengthOk ? "" : " ✗"}` : String(s.length) },
      { label: "Check digits", value: sumOk ? s.slice(2, 4) : `${s.slice(2, 4)} ✗ (the rest of it gives ${fix})` },
      { label: "Account part (BBAN)", value: s.slice(4) },
      { label: "Printed form", value: s.replace(/(.{4})(?=.)/g, "$1 ") },
    ];
  },
  examples: [
    {
      name: "a German IBAN",
      input: "DE89 3704 0044 0532 0130 00",
      expect: (o) =>
        o[0]!.value === "Valid" && o[1]!.value === "Germany" && o[5]!.value === "DE89 3704 0044 0532 0130 00",
    },
    {
      name: "edge: one digit swapped",
      input: "GB82WEST12345698765423",
      expect: (o) => o[0]!.value === "Not valid" && o[3]!.value.startsWith("82 ✗"),
    },
    {
      name: "edge: wrong length",
      input: "NL91ABNA041716430",
      expect: (o) => o[0]!.value === "Not valid" && o[2]!.value === "17 of 18 ✗",
    },
    { name: "invalid: not an IBAN", input: "12345", error: "starts with two letters" },
  ],
};
export default def;
