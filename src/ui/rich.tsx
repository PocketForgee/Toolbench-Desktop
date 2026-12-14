// Unicode superscripts and subscripts (m², [H⁺], CO₂, 10⁻⁵) drawn as <sup>/<sub> around ordinary characters.
// The small code points sit outside the bundled Inter subset and fall back to whatever the phone has, which on
// some devices is a different-looking font or a missing-glyph box; ordinary digits and signs never are.
import { Fragment, type ReactNode } from "react";

const SUP = "⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ⁿⁱ";
const SUP_TO = "0123456789+−=()ni";
const SUB = "₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎ₐₑₒₓₙ";
const SUB_TO = "0123456789+−=()aeoxn";
const RUN = /([⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ⁿⁱ]+)|([₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎ₐₑₒₓₙ]+)/g;

const plain = (run: string, from: string, to: string) => [...run].map((c) => to[from.indexOf(c)] ?? c).join("");

/** `s` with its superscript and subscript runs as <sup>/<sub>; a string with none comes back as it is. */
export function rich(s: string): ReactNode {
  if (!RUN.test(s)) return s;
  RUN.lastIndex = 0;
  const out: ReactNode[] = [];
  let at = 0;
  for (const m of s.matchAll(RUN)) {
    if (m.index > at) out.push(s.slice(at, m.index));
    out.push(
      m[1] ? <sup key={m.index}>{plain(m[1], SUP, SUP_TO)}</sup> : <sub key={m.index}>{plain(m[2]!, SUB, SUB_TO)}</sub>,
    );
    at = m.index + m[0].length;
  }
  if (at < s.length) out.push(s.slice(at));
  return <Fragment>{out}</Fragment>;
}

/** A string to show, or anything already made: only strings are converted. */
export const richNode = (n: ReactNode): ReactNode => (typeof n === "string" ? rich(n) : n);
