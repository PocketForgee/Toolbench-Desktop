import type { ToolDef } from "../../core/types";
import { EMAIL_RE, phoneMatches, URL_RE } from "../_lib/extract";

type Opt = {
  emails: boolean;
  phones: boolean;
  cards: boolean;
  urls: boolean;
  ips: boolean;
  words: string;
  style: "blocks" | "label";
};

type Hit = { at: number; end: number; kind: string };

const CARD = /(?<!\d)(?:\d[ -]?){12,18}\d(?!\d)/g;
const IPV4 = /(?<![\d.])(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)(?![\d.])/g;

/** Luhn check, so order numbers and timestamps aren't mistaken for cards. */
function luhn(digits: string) {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = Number(digits[digits.length - 1 - i]);
    if (i % 2) d = d * 2 > 9 ? d * 2 - 9 : d * 2;
    sum += d;
  }
  return sum % 10 === 0;
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const def: ToolDef<string, string, Opt> = {
  id: "text-redactor",
  name: "Text Redactor",
  category: "Text & writing",
  template: "text",
  keywords: ["redact", "redaction", "hide personal info", "mask pii", "censor text", "anonymize", "black out"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Blacks out emails, phone numbers, card numbers, links, IP addresses and any names you list, before you share a log, a chat or a document. Check the result: unusual formats can slip past.",
  options: {
    defaults: { emails: true, phones: true, cards: true, urls: false, ips: true, words: "", style: "blocks" },
    fields: [
      { key: "words", label: "Also hide these words (comma between)", type: "text", placeholder: "Priya, Acme Ltd" },
      { key: "emails", label: "Emails", type: "toggle" },
      { key: "phones", label: "Phone numbers", type: "toggle" },
      { key: "cards", label: "Card numbers", type: "toggle" },
      { key: "ips", label: "IP addresses", type: "toggle" },
      { key: "urls", label: "Links", type: "toggle" },
      {
        key: "style",
        label: "Replace with",
        type: "segmented",
        choices: [
          ["blocks", "█████"],
          ["label", "[EMAIL]"],
        ],
      },
    ],
  },
  async run(text, o) {
    const hits: Hit[] = [];
    const add = (re: RegExp, kind: string, ok: (m: string) => boolean = () => true) => {
      for (const m of text.matchAll(re)) if (ok(m[0])) hits.push({ at: m.index, end: m.index + m[0].length, kind });
    };
    if (o.urls === true) add(URL_RE, "LINK");
    if (o.emails !== false) add(EMAIL_RE, "EMAIL");
    if (o.cards !== false) add(CARD, "CARD", (m) => luhn(m.replace(/\D/g, "")));
    if (o.ips !== false) add(IPV4, "IP");
    if (o.phones !== false)
      for (const p of phoneMatches(text)) hits.push({ at: p.index, end: p.index + p.value.length, kind: "PHONE" });
    const words = (typeof o.words === "string" ? o.words : "")
      .split(",")
      .map((w) => w.trim())
      .filter(Boolean);
    if (words.length)
      add(new RegExp(`(?<![\\p{L}\\p{N}])(?:${words.map(escape).join("|")})(?![\\p{L}\\p{N}])`, "giu"), "NAME");
    // Earlier and longer matches win; anything overlapping them is already covered.
    hits.sort((a, b) => a.at - b.at || b.end - a.end);
    let out = "",
      pos = 0;
    for (const h of hits) {
      if (h.at < pos) continue;
      const span = text.slice(h.at, h.end);
      out += text.slice(pos, h.at) + (o.style === "label" ? `[${h.kind}]` : span.replace(/[^\s]/gu, "█"));
      pos = h.end;
    }
    return out + text.slice(pos);
  },
  examples: [
    {
      name: "a support ticket",
      input: "From ana@example.com, call +44 20 7946 0958. Card 4242 4242 4242 4242, order A-1029. IP 10.0.0.12",
      opts: { style: "label" },
      expect: "From [EMAIL], call [PHONE]. Card [CARD], order A-1029. IP [IP]",
    },
    {
      name: "edge: names and blocks keep the length",
      input: "Priya met Acme Ltd.",
      opts: { words: "priya, Acme Ltd" },
      expect: "█████ met ████ ███.",
    },
    { name: "edge: nothing to hide", input: "All clear here", expect: "All clear here" },
  ],
};
export default def;
