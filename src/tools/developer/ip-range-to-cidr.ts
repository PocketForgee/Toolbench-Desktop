import { fmtInt } from "../../core/format";
import { ToolError, type ToolDef } from "../../core/types";
import { formatV4, parseCidr4, parseV4, rangeToCidrs } from "../_lib/ip";

const def: ToolDef<string, string> = {
  id: "ip-range-to-cidr",
  name: "IP Range to CIDR",
  category: "Developer",
  template: "converter",
  keywords: ["ip range to cidr", "cidr to range", "firewall rules", "ip block", "allowlist range"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Turns a start–end range of IPv4 addresses into the fewest CIDR blocks (for firewalls and allowlists), or a CIDR block back into its range. One per line.",
  async run(text) {
    const out: string[] = [];
    for (const line of text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)) {
      const r = /^(\S+)\s*(?:-|–|to)\s*(\S+)$/i.exec(line);
      if (r) {
        const lo = parseV4(r[1]!),
          hi = parseV4(r[2]!);
        if (lo > hi) throw new ToolError(`${line}: the start comes after the end.`);
        out.push(rangeToCidrs(lo, hi).join("\n"));
      } else {
        const n = parseCidr4(line);
        out.push(
          `${formatV4(n.network)} – ${formatV4(n.broadcast)}  (${fmtInt(n.broadcast - n.network + 1)} addresses)`,
        );
      }
    }
    return out.join("\n\n");
  },
  examples: [
    {
      name: "a range",
      input: "10.0.0.5 - 10.0.0.20",
      expect: "10.0.0.5/32\n10.0.0.6/31\n10.0.0.8/29\n10.0.0.16/30\n10.0.0.20/32",
    },
    {
      name: "edge: CIDR back to a range",
      input: "172.16.0.0/12",
      expect: "172.16.0.0 – 172.31.255.255  (1,048,576 addresses)",
    },
    { name: "edge: the whole space", input: "0.0.0.0 to 255.255.255.255", expect: "0.0.0.0/0" },
    { name: "invalid: backwards", input: "10.0.0.9 - 10.0.0.1", error: "start comes after" },
  ],
};
export default def;
