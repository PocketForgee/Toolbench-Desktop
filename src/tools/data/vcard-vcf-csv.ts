import { ToolError, type ToolDef } from "../../core/types";
import { readTable, writeCsv } from "../_lib/table";

type Opt = { to: "auto" | "csv" | "vcf" };

const COLS = [
  "name",
  "first name",
  "last name",
  "phone",
  "phone 2",
  "phone 3",
  "email",
  "email 2",
  "organization",
  "title",
  "address",
  "website",
  "birthday",
  "note",
];

/** Folded lines joined, quoted-printable soft breaks joined. */
function lines(src: string): string[] {
  const out: string[] = [];
  for (const raw of src.replace(/\r\n?/g, "\n").split("\n")) {
    if (/^[ \t]/.test(raw) && out.length) out[out.length - 1] += raw.slice(1);
    else if (
      out.length &&
      /QUOTED-PRINTABLE/i.test(out[out.length - 1]!.split(":")[0]!) &&
      out[out.length - 1]!.endsWith("=")
    )
      out[out.length - 1] = out[out.length - 1]!.slice(0, -1) + raw;
    else out.push(raw);
  }
  return out;
}
const qp = (s: string) => {
  const bytes: number[] = [];
  for (let i = 0; i < s.length; i++) {
    if (s[i] === "=" && /^[0-9A-F]{2}$/i.test(s.slice(i + 1, i + 3))) {
      bytes.push(parseInt(s.slice(i + 1, i + 3), 16));
      i += 2;
    } else bytes.push(...new TextEncoder().encode(s[i]!));
  }
  return new TextDecoder().decode(new Uint8Array(bytes));
};
const unesc = (s: string) => s.replace(/\\([nN,;\\])/g, (_, c: string) => (c === "n" || c === "N" ? "\n" : c));
const esc = (s: string) =>
  s
    .replace(/\\/g, "\\\\")
    .replace(/([,;])/g, "\\$1")
    .replace(/\r?\n/g, "\\n");

export function vcfToRows(src: string): string[][] {
  const cards: Map<string, string[]>[] = [];
  let cur: Map<string, string[]> | null = null;
  for (const line of lines(src)) {
    const colon = line.indexOf(":");
    if (colon < 0) continue;
    const [prop, ...params] = line.slice(0, colon).split(";");
    const name = prop!.replace(/^item\d+\./i, "").toUpperCase();
    let value = line.slice(colon + 1);
    if (params.some((p) => /QUOTED-PRINTABLE/i.test(p))) value = qp(value);
    if (name === "BEGIN" && /vcard/i.test(value)) cur = new Map();
    else if (name === "END" && /vcard/i.test(value) && cur) {
      cards.push(cur);
      cur = null;
    } else if (cur) cur.set(name, [...(cur.get(name) ?? []), value]);
  }
  if (!cards.length) throw new ToolError("There's no BEGIN:VCARD … END:VCARD contact in this text.");
  const rows = cards.map((c) => {
    const get = (k: string) => (c.get(k) ?? []).map(unesc);
    const n = (c.get("N")?.[0] ?? "").split(/(?<!\\);/).map(unesc);
    const adr = (c.get("ADR")?.[0] ?? "")
      .split(/(?<!\\);/)
      .map(unesc)
      .filter((x) => x.trim())
      .join(", ");
    const tel = get("TEL");
    const mail = get("EMAIL");
    const first = n[1] ?? "";
    const last = n[0] ?? "";
    return [
      get("FN")[0] || [n[3], first, n[2], last, n[4]].filter(Boolean).join(" "),
      first,
      last,
      tel[0] ?? "",
      tel[1] ?? "",
      tel[2] ?? "",
      mail[0] ?? "",
      mail[1] ?? "",
      (get("ORG")[0] ?? "").replace(/;+$/, "").replace(/;/g, ", "),
      get("TITLE")[0] ?? "",
      adr,
      get("URL")[0] ?? "",
      get("BDAY")[0] ?? "",
      get("NOTE")[0] ?? "",
    ];
  });
  const used = COLS.map((_, i) => i).filter((i) => i < 3 || rows.some((r) => r[i]));
  return [used.map((i) => COLS[i]!), ...rows.map((r) => used.map((i) => r[i]!))];
}

export function rowsToVcf(text: string): string {
  const { head, rows } = readTable(text);
  const find = (...names: RegExp[]) =>
    head
      .map((h, i) => [h.trim().toLowerCase(), i] as const)
      .filter(([h]) => names.some((rx) => rx.test(h)))
      .map(([, i]) => i);
  const fullC = find(/^(full ?name|name|display name|contact)$/);
  const firstC = find(/^(first ?name|given ?name|first)$/);
  const lastC = find(/^(last ?name|surname|family ?name|last)$/);
  const telC = find(/phone|mobile|tel|cell/);
  const mailC = find(/e-?mail/);
  const orgC = find(/^(organi[sz]ation|company|org)$/);
  const titleC = find(/^(title|job title|role)$/);
  const adrC = find(/address/);
  const urlC = find(/^(website|url|web|homepage)$/);
  const bdayC = find(/^(birthday|bday|dob|date of birth)$/);
  const noteC = find(/^(note|notes)$/);
  if (![...fullC, ...firstC, ...lastC, ...telC, ...mailC].length)
    throw new ToolError("Name the columns: name (or first name and last name), phone, email…");
  const v = (r: string[], cs: number[]) => cs.map((i) => (r[i] ?? "").trim()).filter(Boolean);
  return rows
    .map((r) => {
      const first = v(r, firstC)[0] ?? "";
      const last = v(r, lastC)[0] ?? "";
      const fn = v(r, fullC)[0] || [first, last].filter(Boolean).join(" ") || v(r, mailC)[0] || v(r, telC)[0] || "";
      const out = ["BEGIN:VCARD", "VERSION:3.0", `FN:${esc(fn)}`, `N:${esc(last)};${esc(first)};;;`];
      for (const t of v(r, telC)) out.push(`TEL;TYPE=CELL:${esc(t)}`);
      for (const m of v(r, mailC)) out.push(`EMAIL;TYPE=INTERNET:${esc(m)}`);
      for (const [cs, k] of [
        [orgC, "ORG"],
        [titleC, "TITLE"],
        [urlC, "URL"],
        [bdayC, "BDAY"],
        [noteC, "NOTE"],
      ] as const) {
        const x = v(r, cs)[0];
        if (x) out.push(`${k}:${esc(x)}`);
      }
      const a = v(r, adrC)[0];
      if (a) out.push(`ADR;TYPE=HOME:;;${esc(a)};;;;`);
      out.push("END:VCARD");
      return out.join("\r\n");
    })
    .join("\r\n");
}

const def: ToolDef<string, string, Opt> = {
  id: "vcard-vcf-csv",
  name: "vCard (VCF) ↔ CSV",
  category: "Data",
  template: "converter",
  keywords: [
    "vcf to csv",
    "csv to vcf",
    "contacts to excel",
    "import contacts",
    "vcard converter",
    "export phone contacts",
  ],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Turn a contacts file (.vcf, vCard 2.1, 3.0 or 4.0, as phones export it) into a CSV with name, phones, emails, company, address and more, or turn a CSV into a .vcf to import. Old Android exports in quoted-printable are read too.",
  save: { name: "contacts.vcf", mime: "text/vcard" },
  options: {
    defaults: { to: "auto" },
    fields: [
      {
        key: "to",
        label: "Make",
        type: "segmented",
        choices: [
          ["auto", "Auto"],
          ["csv", "CSV"],
          ["vcf", "vCard"],
        ],
      },
    ],
  },
  async run(text, o) {
    if (!text.trim()) return "";
    const toCsv = o.to === "csv" || (o.to !== "vcf" && /BEGIN:VCARD/i.test(text));
    return toCsv ? writeCsv(vcfToRows(text)) : rowsToVcf(text);
  },
  examples: [
    {
      name: "two contacts to CSV",
      input:
        "BEGIN:VCARD\nVERSION:3.0\nFN:Ana Lima\nN:Lima;Ana;;;\nTEL;TYPE=CELL:+91 98765 43210\nTEL;TYPE=WORK:020 1234\nEMAIL:ana@example.com\nORG:Acme\\, Inc.;Sales\nEND:VCARD\nBEGIN:VCARD\nVERSION:2.1\nN;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:Ram=C3=ADrez;Jos=C3=A9;;;\nTEL:555\nEND:VCARD",
      expect:
        'name,first name,last name,phone,phone 2,email,organization\nAna Lima,Ana,Lima,+91 98765 43210,020 1234,ana@example.com,"Acme, Inc., Sales"\nJosé Ramírez,José,Ramírez,555,,,',
    },
    {
      name: "edge: CSV to vCard",
      input: "first name,last name,mobile,email\nAna,Lima,+91 98765,ana@example.com",
      expect:
        "BEGIN:VCARD\r\nVERSION:3.0\r\nFN:Ana Lima\r\nN:Lima;Ana;;;\r\nTEL;TYPE=CELL:+91 98765\r\nEMAIL;TYPE=INTERNET:ana@example.com\r\nEND:VCARD",
    },
    { name: "invalid: no contact", input: "hello", opts: { to: "csv" }, error: "BEGIN:VCARD" },
  ],
};
export default def;
