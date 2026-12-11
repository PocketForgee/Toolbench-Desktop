import { ToolError, type Stat, type ToolDef } from "../../core/types";

/** Sum per the Luhn (mod 10) algorithm, ISO/IEC 7812-1. */
export function luhnSum(d: string) {
  let sum = 0;
  for (let i = 0; i < d.length; i++) {
    let x = Number(d[d.length - 1 - i]);
    if (i % 2) x = x * 2 > 9 ? x * 2 - 9 : x * 2;
    sum += x;
  }
  return sum;
}
const checkDigit = (body: string) => String((10 - (luhnSum(body + "0") % 10)) % 10);

// Issuer prefixes (IIN ranges), most specific first.
const BRANDS: [RegExp, string, number[]][] = [
  [/^3[47]/, "American Express", [15]],
  [/^(5[1-5]|222[1-9]|22[3-9]|2[3-6]|27[01]|2720)/, "Mastercard", [16]],
  // 65 is shared by Discover and RuPay; outside India it's Discover, so Discover is tried first.
  [/^(6011|64[4-9]|65)/, "Discover", [16, 17, 18, 19]],
  [/^(508[5-9]|60|81|82)/, "RuPay", [16]],
  [/^35(2[89]|[3-8])/, "JCB", [16, 17, 18, 19]],
  [/^(30[0-5]|36|38|39)/, "Diners Club", [14, 15, 16, 17, 18, 19]],
  [/^62/, "UnionPay", [16, 17, 18, 19]],
  [/^4/, "Visa", [13, 16, 19]],
  [/^(5[06-9]|6)/, "Maestro", [12, 13, 14, 15, 16, 17, 18, 19]],
];

const def: ToolDef<string, Stat[]> = {
  id: "luhn-card-number-checker",
  name: "Luhn / Card Number Checker",
  category: "Developer",
  template: "text",
  keywords: ["luhn", "credit card validator", "card number check", "check digit", "imei check", "mod 10"],
  io: { in: "text", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Checks a card number, IMEI or other ID with the Luhn check digit and names the card network from its first digits. A pass means no typo, not that the card exists. Nothing leaves this device.",
  async run(text) {
    const d = text.replace(/[\s-]/g, "");
    if (!d) return [];
    if (!/^\d+$/.test(d)) throw new ToolError("Only digits, spaces and dashes.");
    if (d.length < 2 || d.length > 40) throw new ToolError("Enter 2 to 40 digits.");
    const ok = luhnSum(d) % 10 === 0;
    // A network whose prefix and length both fit wins; 15 digits with no such network is an IMEI.
    const exact = BRANDS.find(([re, , lens]) => re.test(d) && lens.includes(d.length));
    const imei = !exact && d.length === 15;
    const brand = exact ?? (imei ? undefined : BRANDS.find(([re]) => re.test(d)));
    return [
      { label: "Luhn check", value: ok ? "Passes" : "Fails" },
      { label: "Looks like", value: brand ? brand[1] : imei ? "IMEI (phone)" : "Unknown issuer" },
      ...(brand
        ? [
            {
              label: "Length",
              value: `${d.length} digits${brand[2].includes(d.length) ? "" : ` (${brand[1]} uses ${brand[2].join(" or ")})`}`,
            },
          ]
        : []),
      { label: "Check digit", value: ok ? d.slice(-1) : `${d.slice(-1)}, should be ${checkDigit(d.slice(0, -1))}` },
      {
        label: "Grouped",
        value:
          brand?.[1] === "American Express"
            ? d.replace(/^(\d{4})(\d{6})(\d{5})$/, "$1 $2 $3")
            : d.replace(/(\d{4})(?=\d)/g, "$1 "),
      },
    ];
  },
  examples: [
    {
      name: "a Visa test number",
      input: "4111 1111 1111 1111",
      expect: (o) => o[0]!.value === "Passes" && o[1]!.value === "Visa" && o[4]!.value === "4111 1111 1111 1111",
    },
    {
      name: "edge: a typo and its fix",
      input: "5555-5555-5555-4445",
      expect: (o) => o[0]!.value === "Fails" && o[1]!.value === "Mastercard" && o[3]!.value === "5, should be 4",
    },
    {
      name: "edge: an IMEI",
      input: "490154203237518",
      expect: (o) => o[0]!.value === "Passes" && o[1]!.value === "IMEI (phone)",
    },
    { name: "invalid: letters", input: "4111-abcd", error: "Only digits" },
  ],
};
export default def;
