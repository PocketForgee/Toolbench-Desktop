import { ToolError, type ToolDef } from "../../core/types";
import { codePoints, fromCodePoints } from "../_lib/codec";

type Opt = { mode: "encode" | "decode" };

const def: ToolDef<string, string, Opt> = {
  id: "text-ascii-codes",
  name: "Text ⇄ ASCII Codes",
  category: "Developer",
  template: "text",
  keywords: ["ascii", "char code", "decimal", "character codes", "charCodeAt", "codes to text"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about: "Each character as its decimal code (ASCII, and Unicode beyond 127), and back.",
  options: {
    defaults: { mode: "encode" },
    fields: [
      {
        key: "mode",
        label: "Direction",
        type: "segmented",
        choices: [
          ["encode", "Text → codes"],
          ["decode", "Codes → text"],
        ],
      },
    ],
  },
  async run(text, o) {
    if (o.mode !== "decode") return codePoints(text).join(" ");
    const parts = text
      .trim()
      .split(/[\s,;]+/)
      .filter(Boolean);
    return fromCodePoints(
      parts.map((p) => {
        if (!/^\d+$/.test(p)) throw new ToolError(`“${p.slice(0, 12)}” isn't a whole number.`);
        return Number(p);
      }),
    );
  },
  examples: [
    { name: "to codes", input: "Hi!", expect: "72 105 33" },
    { name: "edge: beyond ASCII is one code each", input: "é😀", expect: "233 128512" },
    { name: "edge: back, with commas", input: "72,105, 33", opts: { mode: "decode" }, expect: "Hi!" },
    { name: "invalid: a word", input: "72 abc", opts: { mode: "decode" }, error: "whole number" },
  ],
};
export default def;
