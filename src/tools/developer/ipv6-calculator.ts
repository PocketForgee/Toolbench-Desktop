import { fmtInt } from "../../core/format";
import { ToolError, type Stat, type ToolDef } from "../../core/types";
import { compressV6, expandV6, kindV6, parseV6 } from "../_lib/ip";

const def: ToolDef<string, Stat[]> = {
  id: "ipv6-calculator",
  name: "IPv6 Calculator",
  category: "Developer",
  template: "text",
  keywords: ["ipv6 subnet", "ipv6 calculator", "ipv6 prefix", "ipv6 range", "ip6.arpa", "expand ipv6"],
  io: { in: "text", out: "none" },
  platforms: ["windows", "android"],
  about:
    "For an IPv6 address with a prefix (2001:db8:abcd::1/48): the network, its first and last address, how many /64 subnets it holds, both written forms and the reverse DNS name.",
  async run(text) {
    const t = text.trim();
    if (!t) return [];
    const [a, p] = t.split("/");
    const prefix = p === undefined ? 128 : Number(p);
    if (!Number.isInteger(prefix) || prefix < 0 || prefix > 128)
      throw new ToolError("The prefix after / must be 0–128.");
    const n = parseV6(a!);
    const host = (1n << BigInt(128 - prefix)) - 1n;
    const net = n & ~host & ((1n << 128n) - 1n);
    const last = net | host;
    const count = 1n << BigInt(128 - prefix);
    const big = (x: bigint) => (x < 10n ** 15n ? fmtInt(Number(x)) : `2^${128 - prefix}`);
    const nibbles = expandV6(n).replace(/:/g, "").split("").reverse().join(".");
    return [
      { label: "Network", value: `${compressV6(net)}/${prefix}` },
      { label: "First address", value: compressV6(net) },
      { label: "Last address", value: compressV6(last) },
      { label: "Addresses", value: big(count) },
      { label: "/64 subnets", value: prefix > 64 ? "part of one /64" : big(1n << BigInt(64 - prefix)) },
      { label: "Address, short", value: compressV6(n) },
      { label: "Address, full", value: expandV6(n) },
      { label: "Kind", value: kindV6(n) },
      { label: "Reverse DNS", value: `${nibbles}.ip6.arpa` },
    ];
  },
  examples: [
    {
      name: "a /48 site",
      input: "2001:db8:abcd:12::1/48",
      expect: (o) =>
        o[0]!.value === "2001:db8:abcd::/48" &&
        o[2]!.value === "2001:db8:abcd:ffff:ffff:ffff:ffff:ffff" &&
        o[4]!.value === "65,536",
    },
    {
      name: "edge: a single address",
      input: "::1",
      expect: (o) => o[3]!.value === "1" && o[6]!.value === "0000:0000:0000:0000:0000:0000:0000:0001",
    },
    { name: "invalid: prefix too long", input: "2001:db8::/129", error: "0–128" },
  ],
};
export default def;
