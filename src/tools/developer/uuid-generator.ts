import type { ToolDef } from "../../core/types";
import { hexEncode } from "../_lib/codec";
import { count, randomBytes } from "../_lib/random";

type Opt = { version: "4" | "7"; count: number; upper: boolean; hyphens: boolean };

/** RFC 9562: v4 is 122 random bits; v7 puts the Unix time in ms first, so ids sort by creation. */
export function uuid(version: "4" | "7", now = Date.now()) {
  const b = randomBytes(16);
  if (version === "7") for (let i = 0; i < 6; i++) b[i] = Math.floor(now / 2 ** (8 * (5 - i))) & 255;
  b[6] = (b[6]! & 0x0f) | (version === "7" ? 0x70 : 0x40);
  b[8] = (b[8]! & 0x3f) | 0x80;
  const h = hexEncode(b);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

const def: ToolDef<null, string, Opt> = {
  id: "uuid-generator",
  name: "UUID Generator",
  category: "Developer",
  template: "generator",
  keywords: ["uuid", "guid", "unique id", "uuid v4", "uuid v7", "random id"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about: "Random UUIDs (version 4), or time-ordered ones (version 7) that sort by when they were made.",
  options: {
    defaults: { version: "4", count: 1, upper: false, hyphens: true },
    fields: [
      {
        key: "version",
        label: "Version",
        type: "segmented",
        choices: [
          ["4", "v4 random"],
          ["7", "v7 time-ordered"],
        ],
      },
      { key: "count", label: "How many", type: "slider", min: 1, max: 100, ends: ["1", "100"] },
      { key: "upper", label: "Capital letters", type: "toggle" },
      { key: "hyphens", label: "Hyphens", type: "toggle" },
    ],
  },
  async run(_, o) {
    const v = o.version === "7" ? "7" : "4";
    return Array.from({ length: count(o.count) }, () => {
      let id = uuid(v);
      if (o.hyphens === false) id = id.replace(/-/g, "");
      return o.upper === true ? id.toUpperCase() : id;
    }).join("\n");
  },
  examples: [
    {
      name: "one v4",
      input: null,
      expect: (s) => /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(s),
    },
    {
      name: "edge: v7 ids sort by time",
      input: null,
      opts: { version: "7", count: 3 },
      expect: (s) => {
        const ids = s.split("\n");
        return (
          ids.length === 3 &&
          ids.every((x) => x[14] === "7") &&
          Math.abs(parseInt(ids[0]!.replace(/-/g, "").slice(0, 12), 16) - Date.now()) < 5000
        );
      },
    },
    {
      name: "edge: 100, capitals, no hyphens, all different",
      input: null,
      opts: { count: 100, upper: true, hyphens: false },
      expect: (s) => {
        const ids = s.split("\n");
        return ids.length === 100 && new Set(ids).size === 100 && ids.every((x) => /^[0-9A-F]{32}$/.test(x));
      },
    },
  ],
};
export default def;
