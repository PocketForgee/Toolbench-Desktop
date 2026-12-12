import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";
import { words } from "../_lib/num";
import { money } from "../_lib/money";

type Cur = "INR" | "USD" | "GBP" | "EUR" | "AED";
type Opt = { amount: string; currency: Cur };

// Main unit, minor unit, Indian numbering. Cheque style: "Rupees … and … Paise Only" (Indian banks), "… and 50/100 Dollars" (US).
const CUR: Record<Cur, [string, string, boolean]> = {
  INR: ["Rupees", "Paise", true],
  USD: ["Dollars", "Cents", false],
  GBP: ["Pounds", "Pence", false],
  EUR: ["Euros", "Cents", false],
  AED: ["Dirhams", "Fils", false],
};
const title = (s: string) => s.replace(/\b[a-z]/g, (c) => c.toUpperCase());

const def = calc<Opt>({
  id: "amount-in-words-cheque-writer",
  name: "Amount in Words (Cheque Writer)",
  category: "Utilities",
  keywords: ["amount in words", "cheque writing", "rupees in words", "check amount words", "number to words currency"],
  about: "Writes an amount the way a cheque wants it: Rupees Twelve Lakh … Only, or One Thousand … and 50/100 Dollars.",
  options: {
    defaults: { amount: "125050.75", currency: "INR" },
    fields: [
      { key: "amount", label: "Amount", type: "text", placeholder: "125050.75" },
      {
        key: "currency",
        label: "Currency",
        type: "select",
        choices: Object.entries(CUR).map(([k, [m]]) => [k, `${k} (${m})`]),
      },
    ],
  },
  async run(_, { amount, currency }) {
    const c = CUR[currency];
    if (!c) throw new ToolError("Pick a currency.");
    const s = String(amount ?? "").replace(/[\s,_]/g, "");
    const m = /^(\d{1,15})(?:\.(\d{1,2}))?$/.exec(s);
    if (!m) throw new ToolError("Enter an amount of 0 or more with up to 2 decimals, like 1250.50.");
    const whole = BigInt(m[1]!);
    const minor = Number((m[2] ?? "0").padEnd(2, "0"));
    const [unit, sub, indian] = c;
    const main = title(words(whole, indian));
    const text =
      currency === "USD"
        ? `${main} and ${String(minor).padStart(2, "0")}/100 ${unit}`
        : `${unit} ${main}${minor ? ` and ${title(words(BigInt(minor)))} ${sub}` : ""} Only`;
    return {
      primary: { label: "for the words line", value: text },
      rows: [
        ["Figure box", money(s)],
        ["Words only", title(words(whole, indian))],
      ],
    };
  },
  examples: [
    {
      name: "₹1,25,050.75",
      input: null,
      expect: (o) => o.primary.value === "Rupees One Lakh Twenty-Five Thousand Fifty and Seventy-Five Paise Only",
    },
    {
      name: "US cheque style",
      input: null,
      opts: { amount: "1250.5", currency: "USD" },
      expect: (o) =>
        o.primary.value === "One Thousand Two Hundred Fifty and 50/100 Dollars" && row(o, "Figure box") === "1,250.50",
    },
    {
      name: "edge: whole rupees have no paise part",
      input: null,
      opts: { amount: "10000000" },
      expect: (o) => o.primary.value === "Rupees One Crore Only",
    },
    { name: "invalid: three decimals", input: null, opts: { amount: "10.555" }, error: "up to 2 decimals" },
  ],
});
export default def;
