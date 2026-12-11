// User regexes for the regex tools. These tools set `worker: true`, so a pattern that backtracks for ever
// runs off the main thread and is stopped after a few seconds.
import { ToolError } from "../../core/types";

export type RxOpts = { pattern: string; i: boolean; m: boolean; s: boolean; u: boolean };
export const RX_DEFAULTS: RxOpts = { pattern: "", i: false, m: false, s: false, u: false };
export const RX_FIELDS = [
  {
    key: "pattern",
    label: "Pattern",
    type: "text" as const,
    placeholder: "\\d+ or /\\d+/g",
    hint: "JavaScript syntax",
  },
  { key: "i", label: "Ignore case", type: "toggle" as const },
  { key: "m", label: "^ and $ match at each line", type: "toggle" as const },
  { key: "s", label: ". matches new lines", type: "toggle" as const },
  { key: "u", label: "Unicode", type: "toggle" as const, hint: "\\p{L}, \\u{…} and whole emoji" },
];

/** Accepts a bare pattern or a /pattern/flags literal; always global so every match is found. */
export function compile(o: Partial<RxOpts>): RegExp | null {
  const raw = typeof o.pattern === "string" ? o.pattern : "";
  if (!raw) return null;
  const lit = /^\/([\s\S]+)\/([dgimsuyv]*)$/.exec(raw);
  const src = lit ? lit[1]! : raw;
  const flags = new Set(["g", ...(lit?.[2] ?? "")]);
  if (o.i === true) flags.add("i");
  if (o.m === true) flags.add("m");
  if (o.s === true) flags.add("s");
  if (o.u === true && !flags.has("v")) flags.add("u");
  flags.delete("y");
  try {
    return new RegExp(src, [...flags].join(""));
  } catch (e) {
    throw new ToolError(`Not a valid pattern: ${(e as Error).message.replace(/^Invalid regular expression: /, "")}`);
  }
}

/** Every match, capped so a pattern matching each character can't build a giant result. */
export function matches(text: string, re: RegExp, cap = 10_000) {
  const out: RegExpExecArray[] = [];
  for (const m of text.matchAll(re)) {
    out.push(m);
    if (out.length >= cap) break;
  }
  return out;
}
