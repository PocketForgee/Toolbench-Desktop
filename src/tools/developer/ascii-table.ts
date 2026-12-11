import type { ToolDef } from "../../core/types";
import { table } from "../_lib/reference";

const CTRL =
  "NUL null,SOH start of heading,STX start of text,ETX end of text (Ctrl+C),EOT end of transmission (Ctrl+D),ENQ enquiry,ACK acknowledge,BEL bell \\a,BS backspace \\b,HT tab \\t,LF line feed \\n,VT vertical tab \\v,FF form feed \\f,CR carriage return \\r,SO shift out,SI shift in,DLE data link escape,DC1 XON (Ctrl+Q),DC2 device control 2,DC3 XOFF (Ctrl+S),DC4 device control 4,NAK negative acknowledge,SYN synchronous idle,ETB end of block,CAN cancel,EM end of medium,SUB substitute (Ctrl+Z),ESC escape \\e,FS file separator,GS group separator,RS record separator,US unit separator".split(
    ",",
  );

const row = (c: number): string[] => {
  const ch = c < 32 ? CTRL[c]!.split(" ")[0]! : c === 32 ? "space" : c === 127 ? "DEL" : String.fromCharCode(c);
  const name = c < 32 ? CTRL[c]!.slice(CTRL[c]!.indexOf(" ") + 1) : c === 127 ? "delete" : c === 32 ? "" : "";
  return [
    String(c),
    c.toString(16).toUpperCase().padStart(2, "0"),
    c.toString(8).padStart(3, "0"),
    c.toString(2).padStart(7, "0"),
    ch,
    `&#${c};`,
    name,
  ];
};
const ROWS = Array.from({ length: 128 }, (_, c) => row(c));

const def: ToolDef<string, string> = {
  id: "ascii-table",
  name: "ASCII Table",
  category: "Developer",
  template: "text",
  keywords: ["ascii table", "ascii codes", "character codes", "control characters", "char to hex", "ascii chart"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "All 128 ASCII codes in decimal, hex, octal and binary, with control character names. Type characters, numbers (65, 0x41) or a name (tab) to look them up.",
  async run(q) {
    const t = q.trim();
    let rows = ROWS;
    if (t) {
      const num = /^(0x[0-9a-f]+|\d+)$/i.test(t) ? Number(t) : NaN;
      if (num >= 0 && num < 128) rows = [ROWS[num]!];
      else if (t.length <= 8 && [...t].every((c) => c.charCodeAt(0) < 128) && !/^[a-z]{3,}$/i.test(t))
        rows = [...new Set([...t])].map((c) => ROWS[c.charCodeAt(0)]!);
      else rows = ROWS.filter((r) => r.join(" ").toLowerCase().includes(t.toLowerCase()));
      if (!rows.length) return `Nothing matches “${t.slice(0, 40)}”. ASCII covers codes 0–127.`;
    }
    return table(rows, ["Dec", "Hex", "Oct", "Binary", "Char", "HTML", "Name"]);
  },
  examples: [
    {
      name: "look up characters",
      input: "A~",
      expect:
        "Dec  Hex  Oct  Binary   Char  HTML    Name\n65   41   101  1000001  A     &#65;\n126  7E   176  1111110  ~     &#126;",
    },
    {
      name: "edge: a control character by name",
      input: "tab",
      expect: (s) => s.split("\n").length === 3 && s.includes("0001001  HT") && s.includes("vertical tab"),
    },
    { name: "edge: whole table", input: "", expect: (s) => s.split("\n").length === 129 },
  ],
};
export default def;
