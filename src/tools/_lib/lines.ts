// Line tools keep the input's line ending (LF or CRLF) and its final newline.
export function lineOp(text: string, f: (lines: string[]) => string[]) {
  if (!text) return "";
  const nl = text.includes("\r\n") ? "\r\n" : "\n";
  const endsNl = /\r?\n$/.test(text);
  const lines = (endsNl ? text.replace(/\r?\n$/, "") : text).split(/\r?\n/);
  const out = f(lines).join(nl);
  return endsNl && out ? out + nl : out;
}
