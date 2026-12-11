import { ToolError, type Stat, type ToolDef } from "../../core/types";

const WHO = ["Owner", "Group", "Others"];

/** 755, 4755, rwxr-xr-x, -rwsr-xr-x or u=rwx,g=rx,o= → 12 permission bits. */
function parse(s: string): number {
  const t = s.trim();
  if (/^[0-7]{3,4}$/.test(t)) return parseInt(t, 8);
  const ls = /^[-dlcbps]?([r-][w-][xsS-])([r-][w-][xsS-])([r-][w-][xtT-])$/.exec(t);
  if (ls) {
    let bits = 0;
    ls.slice(1, 4).forEach((g, i) => {
      const shift = 6 - i * 3;
      if (g[0] === "r") bits |= 4 << shift;
      if (g[1] === "w") bits |= 2 << shift;
      if ("xst".includes(g[2]!)) bits |= 1 << shift;
      if ("sStT".includes(g[2]!)) bits |= (4 >> i) << 9;
    });
    return bits;
  }
  if (/^([ugoa]*[=+-][rwxst]*)(,[ugoa]*[=+-][rwxst]*)*$/.test(t)) {
    let bits = 0;
    for (const clause of t.split(",")) {
      const [, who = "", op, perms = ""] = /^([ugoa]*)([=+-])([rwxst]*)$/.exec(clause)!;
      const targets = !who || who.includes("a") ? [0, 1, 2] : [...who].map((c) => "ugo".indexOf(c));
      for (const i of targets) {
        const shift = 6 - i * 3;
        let m = 0;
        if (perms.includes("r")) m |= 4 << shift;
        if (perms.includes("w")) m |= 2 << shift;
        if (perms.includes("x")) m |= 1 << shift;
        if (perms.includes("s") && i < 2) m |= (4 >> i) << 9;
        if (perms.includes("t") && i === 2) m |= 1 << 9;
        const all = (7 << shift) | ((i < 2 ? 4 >> i : 1) << 9);
        bits = op === "=" ? (bits & ~all) | m : op === "+" ? bits | m : bits & ~m;
      }
    }
    return bits;
  }
  throw new ToolError("Enter a mode like 755, rwxr-xr-x or u=rwx,go=rx.");
}

const symbolic = (b: number) =>
  WHO.map((_, i) => {
    const shift = 6 - i * 3;
    const special = (b >> 9) & (4 >> i);
    const x = (b >> shift) & 1;
    const sx = i === 2 ? (special ? (x ? "t" : "T") : x ? "x" : "-") : special ? (x ? "s" : "S") : x ? "x" : "-";
    return ((b >> shift) & 4 ? "r" : "-") + ((b >> shift) & 2 ? "w" : "-") + sx;
  }).join("");

const words = (g: number) =>
  [g & 4 && "read", g & 2 && "write", g & 1 && "run"].filter(Boolean).join(", ") || "nothing";

const def: ToolDef<string, Stat[]> = {
  id: "chmod-calculator",
  name: "chmod Calculator",
  category: "Developer",
  template: "text",
  keywords: ["chmod", "file permissions", "755", "unix permissions", "rwx", "octal permissions", "setuid"],
  io: { in: "text", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Unix file permissions in every form: 755 ⇄ rwxr-xr-x ⇄ u=rwx,g=rx,o=rx, with what each group may do and the chmod command. Handles setuid, setgid and sticky bits.",
  async run(text) {
    if (!text.trim()) return [];
    const b = parse(text);
    const oct = (b >> 9 ? (b >> 9).toString() : "") + [6, 3, 0].map((s) => (b >> s) & 7).join("");
    const special = [b & 0o4000 && "setuid", b & 0o2000 && "setgid", b & 0o1000 && "sticky"].filter(Boolean).join(", ");
    return [
      { label: "Octal", value: oct },
      { label: "Symbolic", value: symbolic(b) },
      { label: "Command", value: `chmod ${oct} file` },
      ...WHO.map((w, i) => ({ label: w, value: words((b >> (6 - i * 3)) & 7) })),
      { label: "Special bits", value: special || "none" },
      {
        label: "chmod letters",
        value: ["u", "g", "o"]
          .map(
            (c, i) =>
              `${c}=${symbolic(b & ~0o7000)
                .slice(i * 3, i * 3 + 3)
                .replace(/-/g, "")}`,
          )
          .join(","),
      },
    ];
  },
  examples: [
    {
      name: "a common mode",
      input: "755",
      expect: (o) =>
        o[1]!.value === "rwxr-xr-x" &&
        o[3]!.value === "read, write, run" &&
        o[5]!.value === "read, run" &&
        o[7]!.value === "u=rwx,g=rx,o=rx",
    },
    {
      name: "edge: ls output with setuid",
      input: "-rwsr-xr-x",
      expect: (o) => o[0]!.value === "4755" && o[6]!.value === "setuid",
    },
    { name: "edge: letters", input: "u=rw,go=r", expect: (o) => o[0]!.value === "644" },
    { name: "invalid: 9 is not octal", input: "789", error: "Enter a mode" },
  ],
};
export default def;
