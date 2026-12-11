import type { ToolDef } from "../../core/types";

const SHOW: Record<string, string> = {
  " ": "·",
  "\t": "→",
  "\u00a0": "⍽",
  "\r": "␍",
  "\u200b": "⟨ZWSP⟩",
  "\u200c": "⟨ZWNJ⟩",
  "\u200d": "⟨ZWJ⟩",
  "\ufeff": "⟨BOM⟩",
  "\u2060": "⟨WJ⟩",
  "\u00ad": "⟨SHY⟩",
};

const def: ToolDef<string, string> = {
  id: "whitespace-visualizer",
  name: "Whitespace Visualizer",
  category: "Developer",
  template: "text",
  keywords: ["show whitespace", "tabs vs spaces", "trailing whitespace", "visible spaces", "line endings", "crlf"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Makes spacing visible: · space, → tab, ⍽ no-break space, ␍ carriage return (Windows line ends), ¶ end of line, plus zero-width characters by name.",
  async run(text) {
    if (!text) return "";
    const body = Array.from(text, (c) =>
      c === "\n" ? "¶\n" : (SHOW[c] ?? (/[\u2000-\u200a\u202f\u205f\u3000]/.test(c) ? "⍽" : c)),
    ).join("");
    const lines = text.split("\n");
    const tabs = lines.filter((l) => /^\t/.test(l)).length,
      spaces = lines.filter((l) => /^ /.test(l)).length,
      trailing = lines.filter((l) => /[ \t]+\r?$/.test(l)).length,
      crlf = (text.match(/\r\n/g) ?? []).length;
    const notes = [
      tabs && spaces ? `Mixed indents: ${tabs} lines start with a tab, ${spaces} with spaces` : "",
      trailing ? `${trailing} line${trailing > 1 ? "s" : ""} with trailing spaces` : "",
      crlf && crlf < lines.length - 1
        ? "Mixed line endings (some CRLF, some LF)"
        : crlf
          ? "Windows line endings (CRLF)"
          : "",
    ].filter(Boolean);
    return notes.length ? `${body}\n\n${notes.join("\n")}` : body;
  },
  examples: [
    {
      name: "indents and trailing space",
      input: "\tif x: \n    y",
      expect: "→if·x:·¶\n····y\n\nMixed indents: 1 lines start with a tab, 1 with spaces\n1 line with trailing spaces",
    },
    {
      name: "edge: CRLF and hidden characters",
      input: "a\u00a0b\u200b\r\nc",
      expect: "a⍽b⟨ZWSP⟩␍¶\nc\n\nWindows line endings (CRLF)",
    },
    { name: "edge: empty", input: "", expect: "" },
  ],
};
export default def;
