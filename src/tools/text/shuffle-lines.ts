import type { ToolDef } from "../../core/types";
import { lineOp } from "../_lib/lines";
import { int, shuffle } from "../_lib/random";

type Opt = { pick: number; skipEmpty: boolean };

const def: ToolDef<string, string, Opt> = {
  id: "shuffle-lines",
  name: "Shuffle Lines",
  category: "Text & writing",
  template: "text",
  keywords: ["shuffle lines", "randomize list", "random order", "pick random", "draw names", "raffle"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about: "Puts lines in a fair random order, or picks a few at random: a raffle or a draw from a list of names.",
  options: {
    defaults: { pick: 0, skipEmpty: true },
    fields: [
      { key: "pick", label: "Pick only (0 for all)", type: "number", min: 0, max: 100000 },
      { key: "skipEmpty", label: "Leave out empty lines", type: "toggle" },
    ],
  },
  async run(text, o) {
    const n = int(o.pick, 0, 100_000, 0);
    return lineOp(text.replace(/\r?\n$/, ""), (lines) => {
      const out = shuffle(o.skipEmpty === false ? [...lines] : lines.filter((l) => l.trim()));
      return n > 0 ? out.slice(0, n) : out;
    });
  },
  examples: [
    {
      name: "same lines, new order",
      input: "a\nb\nc\nd\ne",
      expect: (s) => s.split("\n").sort().join("") === "abcde",
    },
    {
      name: "edge: pick 2 of 5",
      input: "Ana\nBo\nCy\nDee\nEli\n",
      opts: { pick: 2 },
      expect: (s) =>
        s.split("\n").length === 2 && s.split("\n").every((x) => "Ana Bo Cy Dee Eli".split(" ").includes(x)),
    },
    { name: "edge: empty lines left out", input: "x\n\n\ny", expect: (s) => s === "x\ny" || s === "y\nx" },
  ],
};
export default def;
