import type { ToolDef } from "../../core/types";

type Opt = { kind: "rot13" | "rot47" };

/** ROT13 rotates letters only; ROT47 rotates every printable ASCII character (! to ~). Both undo themselves. */
export function rot(s: string, kind: Opt["kind"]) {
  if (kind === "rot47") return s.replace(/[!-~]/g, (c) => String.fromCharCode(33 + ((c.charCodeAt(0) - 33 + 47) % 94)));
  return s.replace(/[a-z]/gi, (c) => {
    const a = c <= "Z" ? 65 : 97;
    return String.fromCharCode(a + ((c.charCodeAt(0) - a + 13) % 26));
  });
}

const def: ToolDef<string, string, Opt> = {
  id: "rot13",
  name: "ROT13",
  category: "Developer",
  template: "text",
  keywords: ["rot13", "rot47", "caesar", "cipher", "spoiler", "obfuscate"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about: "Shifts letters by 13 (or all printable ASCII by 47). Run it again to undo.",
  options: {
    defaults: { kind: "rot13" },
    fields: [
      {
        key: "kind",
        label: "Shift",
        type: "segmented",
        choices: [
          ["rot13", "ROT13"],
          ["rot47", "ROT47"],
        ],
      },
    ],
  },
  async run(text, o) {
    return rot(text, o.kind === "rot47" ? "rot47" : "rot13");
  },
  examples: [
    { name: "letters", input: "Hello, World!", expect: "Uryyb, Jbeyq!" },
    { name: "edge: ROT47", input: "Hello!", opts: { kind: "rot47" }, expect: "w6==@P" },
    { name: "edge: non-Latin untouched", input: "é 123", expect: "é 123" },
  ],
};
export default def;
