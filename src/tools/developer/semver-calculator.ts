import { ToolError, type CalcResult, type ToolDef } from "../../core/types";
import { compare, format, parseRange, satisfies, tryParse } from "../_lib/semver";

type Opt = { range: string; versions: string };

const def: ToolDef<null, CalcResult, Opt> = {
  id: "semver-calculator",
  name: "SemVer Calculator",
  category: "Developer",
  template: "calculator",
  keywords: [
    "semver range",
    "npm range",
    "caret tilde",
    "version satisfies",
    "dependency range",
    "package.json version",
  ],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Which versions an npm range like ^1.2.0, ~2.3, >=1 <2 or 1.x || 2.x accepts, using npm's rules (pre-releases only when the range names one).",
  options: {
    defaults: { range: "^1.2.0", versions: "1.1.9\n1.2.0\n1.2.5-beta.1\n1.9.3\n2.0.0" },
    fields: [
      { key: "range", label: "Range", type: "text", placeholder: "^1.2.0" },
      { key: "versions", label: "Versions (one per line)", type: "text", multiline: true },
    ],
  },
  async run(_, o) {
    const range = parseRange(typeof o.range === "string" ? o.range : "");
    const lines = (typeof o.versions === "string" ? o.versions : "")
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!lines.length) throw new ToolError("Add at least one version to check.");
    const bad = lines.find((l) => !tryParse(l));
    if (bad) throw new ToolError(`“${bad.slice(0, 40)}” isn't a semantic version.`);
    const vs = lines.map((l) => tryParse(l)!).sort(compare);
    const ok = vs.filter((v) => satisfies(v, range));
    return {
      primary: { label: `of ${vs.length} versions match`, value: String(ok.length) },
      rows: [
        ["Highest match", ok.length ? format(ok[ok.length - 1]!) : "none"],
        ["Lowest match", ok.length ? format(ok[0]!) : "none"],
      ],
      table: {
        caption: "Sorted, oldest first",
        head: ["Version", "In range"],
        rows: vs.map((v) => [format(v), satisfies(v, range) ? "Yes" : "No"]),
      },
    };
  },
  examples: [
    {
      name: "caret range",
      input: null,
      expect: (o) =>
        o.primary.value === "2" &&
        o.rows![0]![1] === "1.9.3" &&
        o.table!.rows.map((r) => r[1]).join() === "No,Yes,No,Yes,No",
    },
    {
      name: "edge: 0.x caret, x-ranges and ||",
      input: null,
      opts: { range: "^0.2.3 || 3.x", versions: "0.2.9, 0.3.0, 3.0.0-rc.1, 3.4.0" },
      expect: (o) => o.table!.rows.map((r) => r.join(" ")).join() === "0.2.9 Yes,0.3.0 No,3.0.0-rc.1 No,3.4.0 Yes",
    },
    {
      name: "edge: pre-release named in the range",
      input: null,
      opts: { range: ">=2.0.0-beta.2 <2.1", versions: "2.0.0-beta.1\n2.0.0-beta.10\n2.0.1-beta.1\n2.0.5" },
      expect: (o) => o.table!.rows.map((r) => r[1]).join() === "No,Yes,No,Yes",
    },
    { name: "invalid: not a version", input: null, opts: { versions: "1.2" }, error: "isn't a semantic version" },
  ],
};
export default def;
