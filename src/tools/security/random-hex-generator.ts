import type { ToolDef } from "../../core/types";
import { hexEncode } from "../_lib/codec";
import { count, int, randomBytes } from "../_lib/random";

type Opt = { bytes: number; upper: boolean; prefix: boolean; count: number };

const def: ToolDef<null, string, Opt> = {
  id: "random-hex-generator",
  name: "Random Hex Generator",
  category: "Security",
  template: "generator",
  keywords: ["random hex", "hex string", "random bytes", "token", "nonce", "salt"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about: "Random bytes written as hex, for tokens, salts and test keys. 16 bytes is 128 bits.",
  options: {
    defaults: { bytes: 16, upper: false, prefix: false, count: 1 },
    fields: [
      { key: "bytes", label: "Bytes", type: "slider", min: 1, max: 128, ends: ["1", "128"] },
      { key: "upper", label: "Capital letters", type: "toggle" },
      { key: "prefix", label: "Start with 0x", type: "toggle" },
      { key: "count", label: "How many", type: "slider", min: 1, max: 100, ends: ["1", "100"] },
    ],
  },
  async run(_, o) {
    const n = int(o.bytes, 1, 128, 16);
    return Array.from(
      { length: count(o.count) },
      () => (o.prefix === true ? "0x" : "") + hexEncode(randomBytes(n), "", o.upper === true),
    ).join("\n");
  },
  examples: [
    { name: "16 bytes", input: null, expect: (s) => /^[0-9a-f]{32}$/.test(s) },
    {
      name: "edge: 0x and capitals",
      input: null,
      opts: { bytes: 4, upper: true, prefix: true },
      expect: (s) => /^0x[0-9A-F]{8}$/.test(s),
    },
    {
      name: "edge: 10 of one byte",
      input: null,
      opts: { bytes: 1, count: 10 },
      expect: (s) => /^([0-9a-f]{2}\n){9}[0-9a-f]{2}$/.test(s),
    },
  ],
};
export default def;
