import { ToolError, type ToolDef } from "../../core/types";
import { count, int, randomString } from "../_lib/random";

type Opt = {
  length: number;
  upper: boolean;
  lower: boolean;
  digits: boolean;
  symbols: boolean;
  custom: string;
  count: number;
};

const def: ToolDef<null, string, Opt> = {
  id: "random-string-generator",
  name: "Random String Generator",
  category: "Developer",
  template: "generator",
  keywords: ["random string", "random text", "random characters", "token", "test data", "alphanumeric"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about: "Random strings from the characters you choose, or from your own set.",
  options: {
    defaults: { length: 16, upper: true, lower: true, digits: true, symbols: false, custom: "", count: 1 },
    fields: [
      { key: "length", label: "Length", type: "slider", min: 1, max: 256, ends: ["1", "256"] },
      { key: "upper", label: "A–Z", type: "toggle" },
      { key: "lower", label: "a–z", type: "toggle" },
      { key: "digits", label: "0–9", type: "toggle" },
      { key: "symbols", label: "Symbols", type: "toggle", hint: "!#$%&*+-=?@^_" },
      {
        key: "custom",
        label: "Use only these characters",
        type: "text",
        placeholder: "abc123",
        hint: "Overrides the switches",
      },
      { key: "count", label: "How many", type: "slider", min: 1, max: 100, ends: ["1", "100"] },
    ],
  },
  async run(_, o) {
    const custom = typeof o.custom === "string" ? [...new Set(o.custom)].join("") : "";
    const set =
      custom ||
      [
        o.upper === true && "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
        o.lower === true && "abcdefghijklmnopqrstuvwxyz",
        o.digits === true && "0123456789",
        o.symbols === true && "!#$%&*+-=?@^_",
      ]
        .filter(Boolean)
        .join("");
    if (!set) throw new ToolError("Pick at least one kind of character.");
    const n = int(o.length, 1, 256, 16);
    return Array.from({ length: count(o.count) }, () => randomString(set, n)).join("\n");
  },
  examples: [
    { name: "default", input: null, expect: (s) => /^[A-Za-z0-9]{16}$/.test(s) },
    {
      name: "edge: own characters, emoji included",
      input: null,
      opts: { custom: "ab😀", length: 40 },
      expect: (s) => /^(a|b|😀){40}$/u.test(s),
    },
    {
      name: "edge: 5 of length 1, digits only",
      input: null,
      opts: { length: 1, upper: false, lower: false, count: 5 },
      expect: (s) => /^(\d\n){4}\d$/.test(s),
    },
    {
      name: "invalid: nothing chosen",
      input: null,
      opts: { upper: false, lower: false, digits: false },
      error: "at least one",
    },
  ],
};
export default def;
