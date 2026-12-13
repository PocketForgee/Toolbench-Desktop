import type { ToolDef } from "../../core/types";
import { cols, readTable, writeCsv } from "../_lib/table";

type Opt = { mode: "mask" | "label"; columns: string; names: boolean };

const luhn = (d: string) => {
  let s = 0;
  for (let i = 0; i < d.length; i++) {
    let x = Number(d[d.length - 1 - i]);
    if (i % 2) x = x * 2 > 9 ? x * 2 - 9 : x * 2;
    s += x;
  }
  return s % 10 === 0;
};
const stars = (s: string, keepEnd: number) => {
  let seen = 0;
  const total = s.replace(/\D/g, "").length;
  return s.replace(/\d/g, (c) => (++seen > total - keepEnd ? c : "•"));
};

// The rule list, in the order it is applied. Each finds one kind of personal data inside any text.
const RULES: { label: string; rx: RegExp; mask: (m: string) => string | null }[] = [
  { label: "email", rx: /[\w.+-]+@[\w-]+(\.[\w-]+)+/g, mask: (m) => `${m[0]}•••@${m.split("@")[1]}` },
  {
    label: "IBAN",
    rx: /\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,4})?\b/g,
    mask: (m) => `${m.slice(0, 4)}••••${m.replace(/ /g, "").slice(-4)}`,
  },
  { label: "card", rx: /\b\d(?:[ -]?\d){12,18}\b/g, mask: (m) => (luhn(m.replace(/\D/g, "")) ? stars(m, 4) : null) },
  { label: "Aadhaar", rx: /\b[2-9]\d{3}[ -]?\d{4}[ -]?\d{4}\b/g, mask: (m) => stars(m, 4) },
  { label: "SSN", rx: /\b\d{3}-\d{2}-\d{4}\b/g, mask: (m) => stars(m, 4) },
  { label: "PAN", rx: /\b[A-Z]{5}\d{4}[A-Z]\b/g, mask: (m) => `${m.slice(0, 2)}•••••••${m.slice(-1)}` },
  {
    label: "phone",
    rx: /(?<![\w.])\+?\(?\d[\d ()-]{6,17}\d\b/g,
    mask: (m) => (m.replace(/\D/g, "").length >= 7 ? stars(m, 2) : null),
  },
  {
    label: "IP address",
    rx: /\b(\d{1,3})\.(\d{1,3})\.\d{1,3}\.\d{1,3}\b/g,
    mask: (m) => m.replace(/\.\d{1,3}\.\d{1,3}$/, ".x.x"),
  },
];
const NAME_COL =
  /^(full ?name|name|first ?name|last ?name|surname|given ?name|family ?name|contact|customer|patient|employee)$/i;

export function maskText(v: string, mode: Opt["mode"]): string {
  let s = v;
  for (const r of RULES)
    s = s.replace(r.rx, (m) => {
      const x = r.mask(m);
      return x === null ? m : mode === "label" ? `[${r.label}]` : x;
    });
  return s;
}

const def: ToolDef<string, string, Opt> = {
  id: "data-anonymizer-mask-pii",
  name: "Data Anonymizer (mask PII)",
  category: "Data",
  template: "text",
  keywords: [
    "anonymize data",
    "mask pii",
    "redact personal data",
    "hide emails csv",
    "gdpr anonymize",
    "mask phone numbers",
  ],
  io: { in: "csv", out: "csv" },
  platforms: ["windows", "android"],
  about:
    "Mask personal data in a table before you share it. The rules, in order: emails, IBANs, card numbers (only ones that pass the Luhn check), Aadhaar, US SSN, Indian PAN, phone numbers (7+ digits), and IP addresses; people's names in columns called name, first name, surname and the like become initials. Anything else is left as it is, so check the result.",
  options: {
    defaults: { mode: "mask", columns: "", names: true },
    fields: [
      {
        key: "mode",
        label: "Replace with",
        type: "segmented",
        choices: [
          ["mask", "Partly hidden"],
          ["label", "A label like [email]"],
        ],
      },
      { key: "columns", label: "Only these columns", type: "text", placeholder: "blank: every column" },
      { key: "names", label: "Names to initials in name columns", type: "toggle" },
    ],
  },
  async run(text, o) {
    if (!text.trim()) return "";
    const { head, rows } = readTable(text);
    const only = cols(head, o.columns, "Only these columns");
    const use = (i: number) => !only.length || only.includes(i);
    const nameCol = head.map((h, i) => !!o.names && use(i) && NAME_COL.test(h.trim()));
    const out = rows.map((r) =>
      r.map((v, i) => {
        if (!use(i)) return v;
        if (nameCol[i])
          return o.mode === "label"
            ? v.trim()
              ? "[name]"
              : v
            : v
                .trim()
                .split(/\s+/)
                .filter(Boolean)
                .map((w) => `${[...w][0]!.toUpperCase()}.`)
                .join(" ");
        return maskText(v, o.mode);
      }),
    );
    return writeCsv([head, ...out]);
  },
  examples: [
    {
      name: "a customer list",
      input: "name,email,phone,card\nAna Lima,ana.lima@mail.com,+91 98765 43210,4111 1111 1111 1111",
      expect: "name,email,phone,card\nA. L.,a•••@mail.com,+•• ••••• •••10,•••• •••• •••• 1111",
    },
    {
      name: "edge: labels, and numbers that aren't cards stay",
      input: "note,id\nCall 555-123-4567 from 10.0.4.2,1234567890123",
      opts: { mode: "label" },
      expect: "note,id\nCall [phone] from [IP address],[phone]",
    },
    {
      name: "edge: only one column",
      input: "a,b\nx@y.co,x@y.co",
      opts: { columns: "b" },
      expect: "a,b\nx@y.co,x•••@y.co",
    },
  ],
};
export default def;
