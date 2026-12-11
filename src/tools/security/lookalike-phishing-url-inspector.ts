import type { ToolDef } from "../../core/types";
import { toUnicodeDomain } from "../_lib/codec";
import { parseUrl } from "../_lib/url";

// Brands phishing pages copy most often, plus large Indian banks and payment apps.
// Common words (live, office, chase) are left out: they appear in honest names too.
const BRANDS =
  "google gmail youtube apple icloud microsoft outlook paypal amazon facebook instagram whatsapp netflix linkedin twitter dropbox github binance coinbase wellsfargo bankofamerica hsbc barclays onlinesbi hdfcbank icicibank axisbank paytm phonepe flipkart fedex usps adobe roblox spotify".split(
    " ",
  );
// Name parts split at dashes and digits, so secure-paypal-2 has the part "paypal" (and pineapple has none).
const parts = (label: string) => label.split(/[-\d]+/).filter(Boolean);
// Second-level suffixes where the name people register sits one label further left.
const SLD = /\.(co|com|org|net|gov|ac|edu|ne|or)\.[a-z]{2}$/;
const SHORTENERS = new Set(
  "bit.ly t.co tinyurl.com goo.gl is.gd cutt.ly rb.gy ow.ly buff.ly t.ly shorturl.at s.id tiny.cc lnkd.in".split(" "),
);
// Letters that pass for Latin ones, mapped to the letter they imitate (Unicode confusables, the common ones).
const LOOK: Record<string, string> = {
  а: "a",
  е: "e",
  о: "o",
  р: "p",
  с: "c",
  у: "y",
  х: "x",
  і: "i",
  ј: "j",
  ԁ: "d",
  ѕ: "s",
  ӏ: "l",
  ɡ: "g",
  ο: "o",
  α: "a",
  ν: "v",
  τ: "t",
  ı: "i",
  ł: "l",
  ö: "o",
  ü: "u",
  é: "e",
  á: "a",
  í: "i",
  ó: "o",
  "0": "o",
  "1": "l",
};
const skeleton = (s: string) =>
  Array.from(s.normalize("NFC"), (c) => LOOK[c] ?? c)
    .join("")
    .replace(/rn/g, "m")
    .replace(/vv/g, "w")
    .replace(/-/g, "");

function scripts(label: string) {
  const s = new Set<string>();
  for (const ch of label) {
    if (/\p{Script=Latin}/u.test(ch)) s.add("Latin");
    else if (/\p{Script=Cyrillic}/u.test(ch)) s.add("Cyrillic");
    else if (/\p{Script=Greek}/u.test(ch)) s.add("Greek");
    else if (/\p{L}/u.test(ch)) s.add("other");
  }
  return s;
}

const def: ToolDef<string, string> = {
  id: "lookalike-phishing-url-inspector",
  name: "Lookalike / Phishing URL Inspector",
  category: "Security",
  template: "text",
  keywords: [
    "phishing link",
    "fake url",
    "lookalike domain",
    "homograph",
    "punycode",
    "is this link safe",
    "scam link",
  ],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Checks a link for the tricks scam messages use: look-alike letters (pаypal with a Cyrillic а), a brand name in front of someone else's domain, user@host tricks, bare IP addresses and shorteners. It reads the link only and never opens it.",
  async run(text) {
    if (!text.trim()) return "";
    const raw = text.trim().split(/\s+/)[0]!;
    const u = parseUrl(raw);
    const host = toUnicodeDomain(u.hostname).toLowerCase();
    const labels = host.split(".");
    const regIdx = SLD.test(host) ? labels.length - 3 : labels.length - 2;
    const registrable = labels.slice(Math.max(0, regIdx)).join(".");
    const name = labels[Math.max(0, regIdx)] ?? host;
    const warn: string[] = [],
      note: string[] = [];

    if (/@/.test(raw.replace(/^[a-z]+:\/\//i, "").split("/")[0]!))
      warn.push(`Everything before “@” is a disguise: this goes to ${host}, not ${decodeURIComponent(u.username)}.`);
    if (/^\d{1,3}(\.\d{1,3}){3}$|^\[/.test(u.hostname))
      warn.push("The address is a bare IP number, which real companies almost never send.");
    if (u.hostname !== host) note.push(`Written in Punycode (${u.hostname}): it shows as ${host}.`);
    for (const l of labels) {
      const s = scripts(l);
      if (s.size > 1) warn.push(`“${l}” mixes ${[...s].join(" and ")} letters, a classic look-alike trick.`);
    }
    const skel = skeleton(name);
    for (const b of BRANDS) {
      if (name === b) continue;
      if (skel === b) warn.push(`“${name}” is made to look like ${b}, but it is a different name.`);
      else if (parts(name).some((p) => p === b || skeleton(p) === b))
        warn.push(`“${registrable}” contains ${b} but isn't ${b}'s own domain.`);
      else if (labels.slice(0, Math.max(0, regIdx)).some((l) => parts(l).some((p) => p === b || skeleton(p) === b)))
        warn.push(`${b} appears only in front: the real owner is ${registrable}.`);
    }
    if (SHORTENERS.has(host)) note.push("A link shortener: where it ends up can't be seen without opening it.");
    if (u.protocol === "http:") note.push("Not encrypted (http, not https): don't enter passwords or card details.");
    if (/\.(zip|mov)$/.test(host)) note.push(`.${labels.at(-1)} is a real domain ending that looks like a file name.`);
    if (labels.length > 4)
      note.push(`${labels.length} levels deep: long hostnames often hide the real domain at the end.`);
    if (/xn--|%[0-9a-f]{2}/i.test(u.pathname) && /login|verify|account|secure|update/i.test(u.pathname))
      note.push("The path asks you to log in or verify; type the site's address yourself instead.");

    const verdict = warn.length
      ? `Looks risky: ${warn.length} warning${warn.length > 1 ? "s" : ""}`
      : note.length
        ? "No look-alike tricks found, with notes"
        : "No look-alike tricks found";
    return [
      verdict,
      "",
      `Real destination: ${registrable}`,
      `Full host: ${host}`,
      ...(warn.length ? ["", ...warn.map((w) => `⚠ ${w}`)] : []),
      ...(note.length ? ["", ...note.map((n) => `· ${n}`)] : []),
      "",
      "A clean result isn't proof a site is safe: when in doubt, go to the site by typing its address.",
    ].join("\n");
  },
  examples: [
    {
      name: "a Cyrillic look-alike",
      input: "https://xn--pypal-4ve.com/login",
      expect: (s) =>
        s.startsWith("Looks risky") &&
        s.includes("Full host: pаypal.com") &&
        s.includes("mixes Latin and Cyrillic") &&
        s.includes("made to look like paypal"),
    },
    {
      name: "edge: brand in front, user@ trick",
      input: "http://www.paypal.com@secure-paypal.com.verify-login.xyz/",
      expect: (s) =>
        s.includes("Real destination: verify-login.xyz") &&
        s.includes("disguise") &&
        s.includes("paypal appears only in front") &&
        s.includes("Not encrypted"),
    },
    {
      name: "edge: the real site",
      input: "https://www.paypal.com/in/home",
      expect: (s) => s.startsWith("No look-alike tricks found\n"),
    },
  ],
};
export default def;
