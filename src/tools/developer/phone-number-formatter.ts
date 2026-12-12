import { ToolError, type ToolDef } from "../../core/types";

type Opt = { country: string; format: "intl" | "e164" | "national" | "link" };

// shortcut: fixed length and grouping rules for common countries, not libphonenumber's full metadata; add countries as people ask.
type Country = {
  name: string;
  cc: string;
  trunk: string;
  len: number[];
  groups: [RegExp, number[]][];
  usStyle?: boolean;
};
const C: Record<string, Country> = {
  IN: {
    name: "India",
    cc: "91",
    trunk: "0",
    len: [10],
    groups: [
      [/^[6-9]/, [5, 5]],
      [/^(11|2[02]|33|4[04]|80)/, [2, 4, 4]],
      [/./, [3, 3, 4]],
    ],
  },
  US: { name: "United States / Canada", cc: "1", trunk: "1", len: [10], groups: [[/./, [3, 3, 4]]], usStyle: true },
  GB: {
    name: "United Kingdom",
    cc: "44",
    trunk: "0",
    len: [10, 9],
    groups: [
      [/^7/, [4, 6]],
      [/^2/, [2, 4, 4]],
      [/^1\d1|^11/, [3, 3, 4]],
      [/^1/, [4, 6]],
      [/./, [3, 3, 4]],
    ],
  },
  AU: {
    name: "Australia",
    cc: "61",
    trunk: "0",
    len: [9],
    groups: [
      [/^4/, [3, 3, 3]],
      [/./, [1, 4, 4]],
    ],
  },
  CA: { name: "Canada", cc: "1", trunk: "1", len: [10], groups: [[/./, [3, 3, 4]]], usStyle: true },
  AE: {
    name: "United Arab Emirates",
    cc: "971",
    trunk: "0",
    len: [9, 8],
    groups: [
      [/^5/, [2, 3, 4]],
      [/./, [1, 3, 4]],
    ],
  },
  SA: {
    name: "Saudi Arabia",
    cc: "966",
    trunk: "0",
    len: [9],
    groups: [
      [/^5/, [2, 3, 4]],
      [/./, [2, 3, 4]],
    ],
  },
  SG: { name: "Singapore", cc: "65", trunk: "", len: [8], groups: [[/./, [4, 4]]] },
  PK: {
    name: "Pakistan",
    cc: "92",
    trunk: "0",
    len: [10, 9],
    groups: [
      [/^3/, [3, 7]],
      [/./, [2, 7]],
    ],
  },
  BD: { name: "Bangladesh", cc: "880", trunk: "0", len: [10], groups: [[/./, [4, 6]]] },
  NP: {
    name: "Nepal",
    cc: "977",
    trunk: "0",
    len: [10, 8],
    groups: [
      [/^9/, [3, 7]],
      [/./, [1, 7]],
    ],
  },
  LK: { name: "Sri Lanka", cc: "94", trunk: "0", len: [9], groups: [[/./, [2, 3, 4]]] },
  DE: {
    name: "Germany",
    cc: "49",
    trunk: "0",
    len: [10, 11],
    groups: [
      [/^1[5-7]/, [3, 8]],
      [/^(30|40|69|89)/, [2, 8]],
      [/./, [3, 8]],
    ],
  },
  FR: { name: "France", cc: "33", trunk: "0", len: [9], groups: [[/./, [1, 2, 2, 2, 2]]] },
  ES: { name: "Spain", cc: "34", trunk: "", len: [9], groups: [[/./, [3, 3, 3]]] },
  NL: {
    name: "Netherlands",
    cc: "31",
    trunk: "0",
    len: [9],
    groups: [
      [/^6/, [1, 8]],
      [/./, [2, 7]],
    ],
  },
  BR: {
    name: "Brazil",
    cc: "55",
    trunk: "0",
    len: [11, 10],
    groups: [
      [/^\d\d9/, [2, 5, 4]],
      [/./, [2, 4, 4]],
    ],
  },
  MX: { name: "Mexico", cc: "52", trunk: "", len: [10], groups: [[/./, [2, 4, 4]]] },
  JP: {
    name: "Japan",
    cc: "81",
    trunk: "0",
    len: [10, 9],
    groups: [
      [/^[789]0/, [2, 4, 4]],
      [/./, [1, 4, 4]],
    ],
  },
  CN: {
    name: "China",
    cc: "86",
    trunk: "0",
    len: [11, 10],
    groups: [
      [/^1/, [3, 4, 4]],
      [/./, [2, 4, 4]],
    ],
  },
  PH: { name: "Philippines", cc: "63", trunk: "0", len: [10], groups: [[/./, [3, 3, 4]]] },
  NG: { name: "Nigeria", cc: "234", trunk: "0", len: [10], groups: [[/./, [3, 3, 4]]] },
  KE: { name: "Kenya", cc: "254", trunk: "0", len: [9], groups: [[/./, [3, 6]]] },
  ZA: { name: "South Africa", cc: "27", trunk: "0", len: [9], groups: [[/./, [2, 3, 4]]] },
};
// For "+…" numbers: the country owning a calling code. +1 formats the same in the US and Canada.
const BY_CODE = new Map(
  Object.entries(C)
    .filter(([k]) => k !== "CA")
    .map(([, c]) => [c.cc, c]),
);

const group = (n: string, g: number[]) => {
  const out: string[] = [];
  let at = 0;
  for (const [i, len] of g.entries()) {
    out.push(i === g.length - 1 ? n.slice(at) : n.slice(at, at + len));
    at += len;
  }
  return out.filter(Boolean);
};

/** One number to every format, or a reason it can't be. */
export function formatPhone(input: string, home: string): { e164: string; intl: string; national: string } {
  const ext = /\s*(?:ext\.?|x|#)\s*(\d{1,6})\s*$/i.exec(input);
  const main = ext ? input.slice(0, ext.index) : input;
  if (/[a-z]/i.test(main)) throw new ToolError("Letters aren't part of a phone number.");
  let digits = main.replace(/\D/g, "");
  const plus = /^\s*(\+|00)/.test(main);
  if (main.trim().startsWith("00")) digits = digits.slice(2);
  if (!digits) throw new ToolError("No digits found.");
  let c: Country | undefined;
  let nsn = digits;
  if (plus) {
    for (const k of [3, 2, 1]) {
      c = BY_CODE.get(digits.slice(0, k));
      if (c) {
        nsn = digits.slice(k);
        break;
      }
    }
    if (!c) {
      if (digits.length < 8 || digits.length > 15) throw new ToolError("An international number has 8 to 15 digits.");
      const e = `+${digits}`;
      return { e164: e, intl: e, national: e };
    }
  } else {
    c = C[home] ?? C.IN!;
    if (c.trunk && nsn.startsWith(c.trunk) && c.len.includes(nsn.length - c.trunk.length))
      nsn = nsn.slice(c.trunk.length);
    // Someone typed the country code without a +.
    else if (!c.len.includes(nsn.length) && nsn.startsWith(c.cc) && c.len.includes(nsn.length - c.cc.length))
      nsn = nsn.slice(c.cc.length);
  }
  if (c.trunk && plus && nsn.startsWith(c.trunk) && c.len.includes(nsn.length - 1)) nsn = nsn.slice(1);
  if (!c.len.includes(nsn.length))
    throw new ToolError(`${c.name} numbers have ${c.len.join(" or ")} digits after +${c.cc}; this has ${nsn.length}.`);
  const parts = group(nsn, c.groups.find(([re]) => re.test(nsn))![1]);
  const x = ext ? ` ext. ${ext[1]}` : "";
  return {
    e164: `+${c.cc}${nsn}${ext ? `;ext=${ext[1]}` : ""}`,
    intl: `+${c.cc} ${parts.join(" ")}${x}`,
    national: c.usStyle ? `(${parts[0]}) ${parts[1]}-${parts[2]}${x}` : `${c.trunk}${parts.join(" ")}${x}`,
  };
}

const def: ToolDef<string, string, Opt> = {
  id: "phone-number-formatter",
  name: "Phone Number Formatter",
  category: "Developer",
  template: "text",
  keywords: [
    "phone number",
    "e.164",
    "format phone",
    "international format",
    "tel link",
    "normalize numbers",
    "mobile number",
  ],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Cleans up phone numbers, one per line: E.164 for databases and SMS APIs, the international or national way of writing them, or a tel: link. Checks the length for the country.",
  options: {
    defaults: { country: "IN", format: "intl" },
    fields: [
      {
        key: "country",
        label: "Numbers without + are from",
        type: "select",
        choices: Object.entries(C).map(([k, c]) => [k, `${c.name} (+${c.cc})`]),
      },
      {
        key: "format",
        label: "Write as",
        type: "segmented",
        choices: [
          ["intl", "+91 98765 43210"],
          ["e164", "E.164"],
          ["national", "National"],
          ["link", "tel: link"],
        ],
      },
    ],
  },
  async run(text, o) {
    const lines = text.split(/\r?\n/).filter((l) => l.trim());
    const one = (l: string) => {
      const f = formatPhone(l, Object.hasOwn(C, o.country) ? o.country : "IN");
      return o.format === "e164"
        ? f.e164
        : o.format === "national"
          ? f.national
          : o.format === "link"
            ? `tel:${f.e164}`
            : f.intl;
    };
    if (lines.length === 1) return one(lines[0]!);
    return lines
      .map((l) => {
        try {
          return one(l);
        } catch (e) {
          if (e instanceof ToolError) return `${l.trim()}  ← ${e.message}`;
          throw e;
        }
      })
      .join("\n");
  },
  examples: [
    { name: "an Indian mobile with a 0", input: "098765-43210", expect: "+91 98765 43210" },
    {
      name: "edge: a mixed list in E.164",
      input: "+1 (415) 555-0132\n0044 20 7946 0958\n+44 (0)7700 900123 ext 12\n91 98765 43210\n12345",
      opts: { format: "e164" },
      expect:
        "+14155550132\n+442079460958\n+447700900123;ext=12\n+919876543210\n12345  ← India numbers have 10 digits after +91; this has 5.",
    },
    {
      name: "edge: US national style",
      input: "415.555.0132",
      opts: { country: "US", format: "national" },
      expect: "(415) 555-0132",
    },
    { name: "invalid: too short", input: "+91 98765", error: "10 digits" },
    { name: "invalid: letters", input: "call me", error: "Letters" },
  ],
};
export default def;
