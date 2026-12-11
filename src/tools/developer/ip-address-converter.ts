import type { Stat, ToolDef } from "../../core/types";
import { compressV6, expandV6, formatV4, kindV4, kindV6, parseV4, parseV6 } from "../_lib/ip";

const def: ToolDef<string, Stat[]> = {
  id: "ip-address-converter",
  name: "IP Address Converter",
  category: "Developer",
  template: "converter",
  keywords: ["ip address", "ipv4", "ipv6", "decimal", "hex", "binary", "reverse dns", "ip to number"],
  io: { in: "text", out: "none" },
  platforms: ["windows", "android"],
  about: "An IPv4 address as dotted, decimal, hex and binary, or an IPv6 address expanded and compressed.",
  async run(text) {
    const s = text.trim();
    if (!s) return [];
    if (s.includes(":")) {
      const n = parseV6(s);
      const full = expandV6(n);
      const rows: Stat[] = [
        { label: "Compressed", value: compressV6(n) },
        { label: "Expanded", value: full },
        { label: "Type", value: kindV6(n) },
        { label: "Reverse DNS", value: `${[...full.replace(/:/g, "")].reverse().join(".")}.ip6.arpa` },
      ];
      if (n >> 32n === 0xffffn) rows.push({ label: "IPv4", value: formatV4(Number(n & 0xffffffffn)) });
      return rows;
    }
    const n = parseV4(s);
    const dotted = formatV4(n);
    return [
      { label: "Dotted", value: dotted },
      { label: "Decimal", value: String(n) },
      { label: "Hex", value: "0x" + n.toString(16).toUpperCase().padStart(8, "0") },
      {
        label: "Binary",
        value: dotted
          .split(".")
          .map((x) => Number(x).toString(2).padStart(8, "0"))
          .join("."),
      },
      { label: "IPv6-mapped", value: `::ffff:${dotted}` },
      { label: "Reverse DNS", value: `${dotted.split(".").reverse().join(".")}.in-addr.arpa` },
      { label: "Type", value: kindV4(n) },
    ];
  },
  examples: [
    {
      name: "a private IPv4",
      input: "192.168.1.10",
      expect: [
        { label: "Dotted", value: "192.168.1.10" },
        { label: "Decimal", value: "3232235786" },
        { label: "Hex", value: "0xC0A8010A" },
        { label: "Binary", value: "11000000.10101000.00000001.00001010" },
        { label: "IPv6-mapped", value: "::ffff:192.168.1.10" },
        { label: "Reverse DNS", value: "10.1.168.192.in-addr.arpa" },
        { label: "Type", value: "Private (RFC 1918)" },
      ],
    },
    {
      name: "edge: IPv6 compressed per RFC 5952",
      input: "2001:0DB8:0000:0000:0000:ff00:0042:8329",
      expect: (o) => o[0]!.value === "2001:db8::ff00:42:8329" && o[2]!.value === "Documentation",
    },
    {
      name: "edge: decimal back to dotted",
      input: "134744072",
      expect: (o) => o[0]!.value === "8.8.8.8" && o[6]!.value === "Public",
    },
    { name: "invalid: out of range", input: "256.1.1.1", error: "each part must be 0–255" },
    { name: "invalid: two ::", input: "1::2::3", error: "isn't an IPv6 address" },
  ],
};
export default def;
