import { ToolError, type ToolDef } from "../../core/types";
import { num } from "../_lib/calc";
import { shuffle } from "../_lib/random";

type Opt = { names: string; by: string; n: number };

/** Deal shuffled names round-robin into k teams, so sizes differ by at most one. */
export function deal(names: string[], k: number) {
  const teams: string[][] = Array.from({ length: k }, () => []);
  names.forEach((n, i) => teams[i % k]!.push(n));
  return teams;
}

// Fair random split: the names are shuffled with the device's secure random source, then dealt round-robin. Check:
// 10 names into 3 teams → sizes 4, 3, 3; teams of 4 from 10 → 3 teams.
const def: ToolDef<null, string, Opt> = {
  id: "random-team-generator",
  name: "Random Team Generator",
  category: "Productivity",
  template: "generator",
  keywords: [
    "random team generator",
    "split into groups",
    "team picker",
    "random groups",
    "group maker",
    "pair generator",
  ],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Split a list of names into random, evenly sized teams: by the number of teams or by people per team. Tap Again to reshuffle.",
  options: {
    defaults: { names: "Asha\nBen\nChen\nDiya\nEmil\nFatima\nGus\nHana\nIvan\nJoy", by: "teams", n: 3 },
    fields: [
      { key: "names", label: "Names, one a line", type: "text", multiline: true },
      {
        key: "by",
        label: "Split by",
        type: "segmented",
        choices: [
          ["teams", "Number of teams"],
          ["size", "People per team"],
        ],
      },
      { key: "n", label: "How many", type: "number", min: 1, max: 500, step: 1 },
    ],
  },
  async run(_, o) {
    const names = String(o.names ?? "")
      .split(/\n|,/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (names.length < 2) throw new ToolError("Add at least two names.");
    if (names.length > 2000) throw new ToolError("Up to 2,000 names.");
    const n = num(o.n, "How many", 1, 500);
    const k = o.by === "size" ? Math.ceil(names.length / n) : n;
    if (k > names.length) throw new ToolError(`${names.length} names can make at most ${names.length} teams.`);
    return deal(shuffle([...names]), k)
      .map((t, i) => `Team ${i + 1} (${t.length}): ${t.join(", ")}`)
      .join("\n");
  },
  examples: [
    {
      name: "10 names, 3 teams",
      input: null,
      expect: (s) =>
        s
          .split("\n")
          .map((l) => /\((\d+)\)/.exec(l)![1])
          .join() === "4,3,3",
    },
    { name: "teams of 4", input: null, opts: { by: "size", n: 4 }, expect: (s) => s.split("\n").length === 3 },
    {
      name: "edge: everyone placed once",
      input: null,
      expect: (s) =>
        s
          .replace(/Team \d+ \(\d+\): /g, "")
          .split(/\n|, /)
          .sort()
          .join() === "Asha,Ben,Chen,Diya,Emil,Fatima,Gus,Hana,Ivan,Joy",
    },
    { name: "invalid: more teams than people", input: null, opts: { n: 20 }, error: "at most 10 teams" },
  ],
};
export default def;
