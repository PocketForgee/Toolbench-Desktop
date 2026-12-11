import { fmtInt } from "../../core/format";
import { ToolError, type ToolDef } from "../../core/types";
import { formatV4, parseCidr4 } from "../_lib/ip";
import { int } from "../_lib/random";

type Opt = { by: "count" | "prefix" | "hosts"; value: number };

const def: ToolDef<string, string, Opt> = {
  id: "subnet-splitter",
  name: "Subnet Splitter",
  category: "Developer",
  template: "text",
  keywords: ["split subnet", "subnetting", "divide network", "vlsm", "cidr split", "subnet planner"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Splits a network into equal subnets: into a number of pieces, to a prefix like /26, or just big enough for a number of hosts each. Each line shows the range and usable hosts.",
  options: {
    defaults: { by: "count", value: 4 },
    fields: [
      {
        key: "by",
        label: "Split",
        type: "segmented",
        choices: [
          ["count", "Into N subnets"],
          ["prefix", "To prefix /N"],
          ["hosts", "N hosts each"],
        ],
      },
      { key: "value", label: "N", type: "number", min: 1, max: 16777216, step: 1 },
    ],
  },
  async run(text, o) {
    if (!text.trim()) return "";
    const n = parseCidr4(text);
    const v = int(o.value, 1, 16_777_216, 4);
    const prefix =
      o.by === "prefix"
        ? v
        : o.by === "hosts"
          ? 32 - Math.ceil(Math.log2(v <= 1 ? 1 : v + 2))
          : n.prefix + Math.ceil(Math.log2(v));
    if (prefix > 32 || prefix < n.prefix)
      throw new ToolError(`A /${n.prefix} can't be split that way: the new prefix would be /${prefix}.`);
    const count = 2 ** (prefix - n.prefix);
    if (count > 4096) throw new ToolError(`That makes ${fmtInt(count)} subnets; up to 4,096 are listed.`);
    const size = 2 ** (32 - prefix);
    const hosts = prefix === 32 ? 1 : prefix === 31 ? 2 : size - 2;
    const lines = Array.from({ length: count }, (_, i) => {
      const net = n.network + i * size;
      const [a, b] = prefix >= 31 ? [net, net + size - 1] : [net + 1, net + size - 2];
      return `${`${formatV4(net)}/${prefix}`.padEnd(19)} ${formatV4(a)} – ${formatV4(b)}`;
    });
    return `${fmtInt(count)} subnets of /${prefix}, ${fmtInt(hosts)} usable hosts each\n\n${lines.join("\n")}`;
  },
  examples: [
    {
      name: "a /24 into 4",
      input: "192.168.10.0/24",
      expect:
        "4 subnets of /26, 62 usable hosts each\n\n192.168.10.0/26     192.168.10.1 – 192.168.10.62\n192.168.10.64/26    192.168.10.65 – 192.168.10.126\n192.168.10.128/26   192.168.10.129 – 192.168.10.190\n192.168.10.192/26   192.168.10.193 – 192.168.10.254",
    },
    {
      name: "edge: 50 hosts each fit in /26",
      input: "10.0.0.0/25",
      opts: { by: "hosts", value: 50 },
      expect: (s) => s.startsWith("2 subnets of /26"),
    },
    {
      name: "invalid: prefix shorter than the network",
      input: "10.0.0.0/24",
      opts: { by: "prefix", value: 16 },
      error: "can't be split",
    },
  ],
};
export default def;
