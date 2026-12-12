import { ToolError, type ToolDef } from "../../core/types";
import { net } from "../_lib/online";

const TYPES: Record<number, string> = {
  1: "A",
  2: "NS",
  5: "CNAME",
  6: "SOA",
  12: "PTR",
  15: "MX",
  16: "TXT",
  28: "AAAA",
  33: "SRV",
  65: "HTTPS",
  257: "CAA",
};
const ASK = ["A", "AAAA", "CNAME", "MX", "NS", "TXT", "SOA", "CAA", "SRV", "PTR"] as const;
const RESOLVERS = {
  cloudflare: ["https://cloudflare-dns.com/dns-query", "Cloudflare"],
  google: ["https://dns.google/resolve", "Google"],
  quad9: ["https://dns.quad9.net:5053/dns-query", "Quad9"],
} as const;
const STATUS: Record<number, string> = {
  1: "the query was malformed",
  2: "the server failed",
  3: "no such domain",
  5: "the server refused",
};

type Opt = { type: "all" | (typeof ASK)[number]; resolver: keyof typeof RESOLVERS };
type Answer = { name: string; type: number; TTL: number; data: string };

/** A name ready to ask: IDN to punycode, an IP to its reverse (PTR) name. */
export function queryName(input: string, type: string): string {
  const s = input
    .trim()
    .replace(/^[a-z]+:\/\//i, "")
    .replace(/[/?#:].*$/, "")
    .replace(/\.$/, "");
  const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(s);
  if (v4 && v4.slice(1).every((x) => +x < 256)) {
    if (type !== "PTR") throw new ToolError("That's an IP address: pick PTR to find its name.");
    return v4.slice(1).reverse().join(".") + ".in-addr.arpa";
  }
  let host: string;
  try {
    host = new URL(`http://${s}`).hostname;
  } catch {
    throw new ToolError("Type a domain name, like example.com.");
  }
  if (!/^(?=.{1,253}$)([a-z0-9_]([a-z0-9-_]{0,61}[a-z0-9])?\.)*[a-z0-9-]{2,63}$/i.test(host) || !host.includes("."))
    throw new ToolError("Type a domain name, like example.com.");
  return host;
}

const ttl = (s: number) =>
  s >= 86400
    ? `${Math.round(s / 86400)} d`
    : s >= 3600
      ? `${Math.round(s / 3600)} h`
      : s >= 60
        ? `${Math.round(s / 60)} min`
        : `${s} s`;

const def: ToolDef<string, string, Opt> = {
  id: "dns-lookup-online-doh",
  name: "DNS Lookup (online, DoH)",
  category: "Developer",
  template: "text",
  online: true,
  action: "Look up",
  keywords: ["dns lookup", "mx record", "txt record", "check dns", "nslookup", "dig online", "dns over https"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Looks up a domain's DNS records (A, AAAA, MX, TXT, NS and more) over encrypted DNS-over-HTTPS. Needs internet: only the domain name is sent, to the resolver you pick, when you tap Look up.",
  options: {
    defaults: { type: "all", resolver: "cloudflare" },
    fields: [
      {
        key: "type",
        label: "Records",
        type: "select",
        choices: [["all", "Common (A, AAAA, CNAME, MX, NS, TXT)"], ...ASK.map((t) => [t, t] as [string, string])],
      },
      {
        key: "resolver",
        label: "Ask",
        type: "segmented",
        choices: Object.entries(RESOLVERS).map(([k, [, n]]) => [k, n] as [string, string]),
      },
    ],
  },
  async run(input, o, ctx) {
    if (!input.trim()) return "";
    const types =
      o.type === "all" ? ["A", "AAAA", "CNAME", "MX", "NS", "TXT"] : ASK.includes(o.type) ? [o.type] : ["A"];
    const name = queryName(input, types[0]!);
    const [base, who] = RESOLVERS[o.resolver] ?? RESOLVERS.cloudflare;
    const replies = await Promise.all(
      types.map(async (t) => {
        const r = await net(`${base}?name=${encodeURIComponent(name)}&type=${t}`, {
          headers: { accept: "application/dns-json" },
          signal: ctx.signal,
          what: who,
        });
        return (await r.json().catch(() => ({}))) as { Status?: number; Answer?: Answer[] };
      }),
    );
    const bad = replies.find((r) => r.Status && r.Status !== 0);
    if (bad && replies.every((r) => r.Status === bad.Status))
      throw new ToolError(`${name}: ${STATUS[bad.Status!] ?? `error ${bad.Status}`}.`);
    const seen = new Set<string>();
    const rows: string[] = [];
    for (const r of replies)
      for (const a of r.Answer ?? []) {
        const line = `${(TYPES[a.type] ?? String(a.type)).padEnd(6)} ${a.data}`;
        if (seen.has(line)) continue;
        seen.add(line);
        rows.push(`${line}   · ${ttl(a.TTL)}`);
      }
    return `${name} · from ${who}\n\n${rows.length ? rows.join("\n") : `No ${types.join(", ")} records.`}`;
  },
  examples: [
    {
      name: "A record from the resolver",
      input: "example.com",
      opts: { type: "A" },
      fetch: {
        "name=example.com&type=A": {
          Status: 0,
          Answer: [{ name: "example.com.", type: 1, TTL: 3600, data: "93.184.215.14" }],
        },
      },
      expect: "example.com · from Cloudflare\n\nA      93.184.215.14   · 1 h",
    },
    {
      name: "edge: a URL is trimmed to its host and an IP asks PTR",
      input: "8.8.8.8",
      opts: { type: "PTR", resolver: "google" },
      fetch: {
        "8.8.8.8.in-addr.arpa&type=PTR": {
          Status: 0,
          Answer: [{ name: "8.8.8.8.in-addr.arpa.", type: 12, TTL: 60, data: "dns.google." }],
        },
      },
      expect: "8.8.8.8.in-addr.arpa · from Google\n\nPTR    dns.google.   · 1 min",
    },
    {
      name: "invalid: no such domain",
      input: "nope.invalid",
      opts: { type: "A" },
      fetch: { "nope.invalid": { Status: 3 } },
      error: "no such domain",
    },
    { name: "invalid: offline", input: "example.com", error: "internet" },
  ],
};
export default def;
