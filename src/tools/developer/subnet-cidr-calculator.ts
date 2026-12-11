import { fmtInt } from "../../core/format";
import type { Stat, ToolDef } from "../../core/types";
import { formatV4, kindV4, parseCidr4 } from "../_lib/ip";

const bin = (n: number) =>
  (n >>> 0)
    .toString(2)
    .padStart(32, "0")
    .replace(/(.{8})(?!$)/g, "$1.");

const def: ToolDef<string, Stat[]> = {
  id: "subnet-cidr-calculator",
  name: "Subnet / CIDR Calculator",
  category: "Developer",
  template: "text",
  keywords: ["subnet calculator", "cidr", "netmask", "ip range", "broadcast address", "usable hosts", "wildcard mask"],
  io: { in: "text", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Network, broadcast, first and last host, usable hosts, netmask and wildcard for an IPv4 block like 192.168.1.10/24 or 10.0.0.5 255.255.255.0.",
  async run(text) {
    if (!text.trim()) return [];
    const n = parseCidr4(text);
    const total = 2 ** (32 - n.prefix);
    // /31 links use both addresses (RFC 3021); /32 is a single host.
    const first = n.prefix >= 31 ? n.network : n.network + 1;
    const last = n.prefix >= 31 ? n.broadcast : n.broadcast - 1;
    const usable = n.prefix === 32 ? 1 : n.prefix === 31 ? 2 : total - 2;
    return [
      { label: "Network", value: `${formatV4(n.network)}/${n.prefix}` },
      { label: "Usable hosts", value: fmtInt(usable) },
      { label: "First host", value: formatV4(first) },
      { label: "Last host", value: formatV4(last) },
      { label: "Broadcast", value: n.prefix >= 31 ? "none" : formatV4(n.broadcast) },
      { label: "Netmask", value: formatV4(n.mask) },
      { label: "Wildcard", value: formatV4(~n.mask >>> 0) },
      { label: "Addresses", value: fmtInt(total) },
      { label: "Kind", value: kindV4(n.addr) },
      { label: "Mask in binary", value: bin(n.mask) },
    ];
  },
  examples: [
    {
      name: "a home network",
      input: "192.168.1.130/26",
      expect: (o) =>
        o[0]!.value === "192.168.1.128/26" &&
        o[1]!.value === "62" &&
        o[2]!.value === "192.168.1.129" &&
        o[4]!.value === "192.168.1.191" &&
        o[5]!.value === "255.255.255.192" &&
        o[6]!.value === "0.0.0.63",
    },
    {
      name: "edge: netmask form and a /31 link",
      input: "10.0.0.7 255.255.255.254",
      expect: (o) => o[0]!.value === "10.0.0.6/31" && o[1]!.value === "2" && o[4]!.value === "none",
    },
    { name: "invalid: bad netmask", input: "10.0.0.1 255.0.255.0", error: "isn't a valid netmask" },
  ],
};
export default def;
