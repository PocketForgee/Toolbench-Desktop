import type { Stat, ToolDef } from "../../core/types";
import { toUnicodeDomain } from "../_lib/codec";
import { parseUrl } from "../_lib/url";

const PORTS: Record<string, string> = { "http:": "80", "https:": "443", "ftp:": "21", "ws:": "80", "wss:": "443" };

const def: ToolDef<string, Stat[]> = {
  id: "url-parser",
  name: "URL Parser",
  category: "Developer",
  template: "text",
  keywords: ["url parser", "parse url", "url parts", "query params", "hostname", "path", "url decode"],
  io: { in: "text", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Splits a link into scheme, host, port, path, each query parameter (decoded) and the fragment. Tap any part to copy it.",
  async run(text) {
    if (!text.trim()) return [];
    const u = parseUrl(text);
    const rows: Stat[] = [
      { label: "Scheme", value: u.protocol.replace(/:$/, "") },
      { label: "Host", value: u.hostname },
    ];
    if (u.hostname.includes("xn--")) rows.push({ label: "Host as written", value: toUnicodeDomain(u.hostname) });
    rows.push({ label: "Port", value: u.port || `${PORTS[u.protocol] ?? "none"} (default)` });
    if (u.username)
      rows.push({ label: "User", value: decodeURIComponent(u.username) + (u.password ? " (and a password!)" : "") });
    rows.push({ label: "Path", value: safeDecode(u.pathname) });
    for (const [k, v] of u.searchParams) rows.push({ label: `?${k}`, value: v });
    if (u.hash) rows.push({ label: "Fragment", value: safeDecode(u.hash.slice(1)) });
    rows.push({ label: "Origin", value: u.origin });
    return rows;
  },
  examples: [
    {
      name: "a full link",
      input: "https://shop.example.com:8443/en/caf%C3%A9?q=cold+brew&size=L#reviews",
      expect: (o) =>
        o.map((s) => `${s.label}=${s.value}`).join("|") ===
        "Scheme=https|Host=shop.example.com|Port=8443|Path=/en/café|?q=cold brew|?size=L|Fragment=reviews|Origin=https://shop.example.com:8443",
    },
    {
      name: "edge: no scheme, international domain",
      input: "bücher.de/x",
      expect: (o) =>
        o[1]!.value === "xn--bcher-kva.de" && o[2]!.value === "bücher.de" && o[3]!.value === "443 (default)",
    },
    { name: "invalid: not a link", input: "http://exa mple.com", error: "isn't a link" },
  ],
};
export default def;

function safeDecode(s: string) {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}
