import type { ToolDef } from "../../core/types";
import { base64Encode } from "../_lib/codec";
import { count, int, randomBytes } from "../_lib/random";

type Opt = { bytes: number; urlSafe: boolean; count: number };

const def: ToolDef<null, string, Opt> = {
  id: "random-base64-key-generator",
  name: "Random Base64 / Key Generator",
  category: "Security",
  template: "generator",
  keywords: ["base64 key", "random key", "api key", "secret", "random bytes", "token"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about: "Random bytes written as Base64: API keys, secrets and tokens. 32 bytes is 256 bits.",
  options: {
    defaults: { bytes: 32, urlSafe: false, count: 1 },
    fields: [
      { key: "bytes", label: "Bytes", type: "slider", min: 8, max: 128, ends: ["8", "128"] },
      { key: "urlSafe", label: "URL-safe (- and _, no padding)", type: "toggle" },
      { key: "count", label: "How many", type: "slider", min: 1, max: 100, ends: ["1", "100"] },
    ],
  },
  async run(_, o) {
    const n = int(o.bytes, 8, 128, 32);
    return Array.from({ length: count(o.count) }, () => base64Encode(randomBytes(n), o.urlSafe === true)).join("\n");
  },
  examples: [
    { name: "32 bytes", input: null, expect: (s) => /^[A-Za-z0-9+/]{43}=$/.test(s) },
    {
      name: "edge: URL-safe",
      input: null,
      opts: { urlSafe: true, bytes: 30 },
      expect: (s) => /^[A-Za-z0-9_-]{40}$/.test(s),
    },
    {
      name: "edge: 3 keys of 8 bytes",
      input: null,
      opts: { bytes: 8, count: 3 },
      expect: (s) => s.split("\n").length === 3 && s.split("\n").every((x) => atob(x).length === 8),
    },
  ],
};
export default def;
