// A LaTeX subset for documents, read into the engine's PDF blocks and an HTML preview at once. Covers what
// letters, notes, reports and homework use: title, sections, paragraphs, bold/italic, lists, tables, quotes,
// verbatim, footnotes, and maths written as Unicode (Greek, operators, powers, fractions, roots). Not a TeX
// engine: no macros, packages, figures or page layout commands; those are skipped and listed.
import type { PdfBlock } from "../../core/pdfdoc";

/** Style switches the engine's PDF writer reads inside text (crates/engine/src/doc.rs). */
export const BOLD = "\u{E001}";
export const ITALIC = "\u{E002}";

export type TexOut = {
  title: string;
  blocks: PdfBlock[];
  html: string;
  skipped: string[];
  size: number;
  paper: string;
};

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// ---------- maths ----------

const SYMBOLS: Record<string, string> = {
  alpha: "α",
  beta: "β",
  gamma: "γ",
  delta: "δ",
  epsilon: "ε",
  varepsilon: "ε",
  zeta: "ζ",
  eta: "η",
  theta: "θ",
  vartheta: "ϑ",
  iota: "ι",
  kappa: "κ",
  lambda: "λ",
  mu: "μ",
  nu: "ν",
  xi: "ξ",
  pi: "π",
  varpi: "ϖ",
  rho: "ρ",
  sigma: "σ",
  varsigma: "ς",
  tau: "τ",
  upsilon: "υ",
  phi: "φ",
  varphi: "φ",
  chi: "χ",
  psi: "ψ",
  omega: "ω",
  Gamma: "Γ",
  Delta: "Δ",
  Theta: "Θ",
  Lambda: "Λ",
  Xi: "Ξ",
  Pi: "Π",
  Sigma: "Σ",
  Upsilon: "Υ",
  Phi: "Φ",
  Psi: "Ψ",
  Omega: "Ω",
  le: "≤",
  leq: "≤",
  ge: "≥",
  geq: "≥",
  ne: "≠",
  neq: "≠",
  approx: "≈",
  sim: "~",
  equiv: "≡",
  infty: "∞",
  pm: "±",
  mp: "∓",
  times: "×",
  cdot: "·",
  div: "÷",
  to: "→",
  rightarrow: "→",
  leftarrow: "←",
  Rightarrow: "⇒",
  Leftarrow: "⇐",
  Leftrightarrow: "⇔",
  leftrightarrow: "↔",
  implies: "⇒",
  iff: "⇔",
  mapsto: "↦",
  sum: "∑",
  prod: "∏",
  int: "∫",
  oint: "∮",
  partial: "∂",
  nabla: "∇",
  in: "∈",
  notin: "∉",
  subset: "⊂",
  subseteq: "⊆",
  supset: "⊃",
  cup: "∪",
  cap: "∩",
  forall: "∀",
  exists: "∃",
  neg: "¬",
  land: "∧",
  wedge: "∧",
  lor: "∨",
  vee: "∨",
  emptyset: "∅",
  varnothing: "∅",
  circ: "∘",
  degree: "°",
  prime: "′",
  ldots: "…",
  cdots: "⋯",
  dots: "…",
  angle: "∠",
  perp: "⊥",
  parallel: "∥",
  propto: "∝",
  therefore: "∴",
  because: "∵",
  ell: "ℓ",
  hbar: "ħ",
  Re: "ℜ",
  Im: "ℑ",
  aleph: "ℵ",
  sqrt: "√",
  langle: "⟨",
  rangle: "⟩",
  lfloor: "⌊",
  rfloor: "⌋",
  lceil: "⌈",
  rceil: "⌉",
  quad: " ",
  qquad: "  ",
  ",": " ",
  ";": " ",
  ":": " ",
  "!": "",
  " ": " ",
  sin: "sin",
  cos: "cos",
  tan: "tan",
  log: "log",
  ln: "ln",
  exp: "exp",
  lim: "lim",
  max: "max",
  min: "min",
  det: "det",
  sec: "sec",
  csc: "csc",
  cot: "cot",
  arcsin: "arcsin",
  arccos: "arccos",
  arctan: "arctan",
  sinh: "sinh",
  cosh: "cosh",
  tanh: "tanh",
  gcd: "gcd",
  mod: "mod",
  bmod: "mod",
  deg: "deg",
  "{": "{",
  "}": "}",
  "|": "‖",
  "%": "%",
  $: "$",
  "&": "&",
  "#": "#",
  _: "_",
};
const BLACKBOARD: Record<string, string> = { R: "ℝ", N: "ℕ", Z: "ℤ", Q: "ℚ", C: "ℂ", P: "ℙ" };
/** Signs the PDF font lacks, and what the PDF shows instead. */
export const PDF_FALLBACK: Record<string, string> = {
  "∈": " in ",
  "∉": " not in ",
  "⊂": " ⊂ ",
  "⊆": " ⊆ ",
  "⊃": " ⊃ ",
  "∪": " ∪ ",
  "∩": " ∩ ",
  "∀": "for all ",
  "∃": "there is ",
  "∧": " and ",
  "∨": " or ",
  ℝ: "R",
  ℕ: "N",
  ℤ: "Z",
  ℚ: "Q",
  ℂ: "C",
  ℙ: "P",
  "⋅": "·",
  "∘": "o",
  "∼": "~",
  "≡": "≡",
  "∝": " ∝ ",
  "∅": "∅",
  "∴": "∴",
  "∵": "∵",
  "∠": "∠",
  "⊥": "⊥",
  "∥": "‖",
  "⟨": "<",
  "⟩": ">",
  "⋯": "…",
  "∮": "∫",
};
const SUP: Record<string, string> = {
  "0": "⁰",
  "1": "¹",
  "2": "²",
  "3": "³",
  "4": "⁴",
  "5": "⁵",
  "6": "⁶",
  "7": "⁷",
  "8": "⁸",
  "9": "⁹",
  "+": "⁺",
  "-": "⁻",
  "=": "⁼",
  "(": "⁽",
  ")": "⁾",
  n: "ⁿ",
  i: "ⁱ",
};
const SUB: Record<string, string> = {
  "0": "₀",
  "1": "₁",
  "2": "₂",
  "3": "₃",
  "4": "₄",
  "5": "₅",
  "6": "₆",
  "7": "₇",
  "8": "₈",
  "9": "₉",
  "+": "₊",
  "-": "₋",
  "=": "₌",
  "(": "₍",
  ")": "₎",
  a: "ₐ",
  e: "ₑ",
  o: "ₒ",
  x: "ₓ",
  h: "ₕ",
  k: "ₖ",
  l: "ₗ",
  m: "ₘ",
  n: "ₙ",
  p: "ₚ",
  s: "ₛ",
  t: "ₜ",
  i: "ᵢ",
  j: "ⱼ",
  r: "ᵣ",
  u: "ᵤ",
  v: "ᵥ",
};

/** The group starting at s[i] ("{...}" or one character or one command); its text and where it ends. */
function arg(s: string, i: number): [string, number] {
  while (s[i] === " ") i++;
  if (s[i] === "{") {
    let depth = 0;
    for (let j = i; j < s.length; j++) {
      if (s[j] === "\\") {
        j++;
        continue;
      }
      if (s[j] === "{") depth++;
      else if (s[j] === "}" && --depth === 0) return [s.slice(i + 1, j), j + 1];
    }
    return [s.slice(i + 1), s.length];
  }
  if (s[i] === "\\") {
    const m = /^\\([a-zA-Z]+|.)/.exec(s.slice(i));
    if (m) return [m[0], i + m[0].length];
  }
  return [s[i] ?? "", i + 1];
}

/** An optional [...] at s[i]. */
function opt(s: string, i: number): [string, number] {
  if (s[i] !== "[") return ["", i];
  const e = s.indexOf("]", i);
  return e < 0 ? ["", i] : [s.slice(i + 1, e), e + 1];
}

const wrapIf = (t: string) => (/^[\p{L}\p{N}.′]+$/u.test(t) || t.length <= 1 ? t : `(${t})`);

/** Signs set with a space each side, as TeX does. */
const SPACED = new Set([..."=<>≤≥≠≈→←⇒⇐⇔↔↦∈∉⊂⊆⊃≡∝×·÷±∓∪∩∧∨"]);
const BIG = new Set([
  "sum",
  "prod",
  "int",
  "oint",
  "lim",
  "max",
  "min",
  "log",
  "ln",
  "exp",
  "sin",
  "cos",
  "tan",
  "sec",
  "csc",
  "cot",
  "arcsin",
  "arccos",
  "arctan",
  "sinh",
  "cosh",
  "tanh",
  "det",
  "gcd",
  "deg",
]);

/** LaTeX maths as plain Unicode text: x^2 → x², \frac{a}{b} → a/b, \alpha → α. Spaces in the source don't count. */
export function mathText(s: string): string {
  let out = "";
  let i = 0;
  // After a big operator or a function name and its scripts, a space before what follows.
  let gap = false;
  const put = (t: string) => {
    if (SPACED.has(t)) out += ` ${t} `;
    else if ((t === "+" || t === "−") && /[^\s([{=+−,]$/.test(out)) out += ` ${t} `;
    else out += t;
  };
  while (i < s.length) {
    const c = s[i]!;
    if (gap && c !== "^" && c !== "_" && c !== " ") {
      out += " ";
      gap = false;
    }
    if (c === "\\") {
      const m = /^\\([a-zA-Z]+|.)/.exec(s.slice(i));
      const name = m ? m[1]! : "";
      i += m ? m[0].length : 1;
      if (name === "frac" || name === "dfrac" || name === "tfrac") {
        const [a, j] = arg(s, i);
        const [b, k] = arg(s, j);
        i = k;
        out += `${wrapIf(mathText(a))}/${wrapIf(mathText(b))}`;
      } else if (name === "sqrt") {
        const [n, j] = opt(s, i);
        const [a, k] = arg(s, j);
        i = k;
        const root = n === "3" ? "∛" : n === "4" ? "∜" : n ? `${[...n].map((d) => SUP[d] ?? d).join("")}√` : "√";
        out += root + wrapIf(mathText(a));
      } else if (name === "mathbb") {
        const [a, j] = arg(s, i);
        i = j;
        out += [...a].map((ch) => BLACKBOARD[ch] ?? ch).join("");
      } else if (/^(mathrm|text|mathbf|mathit|mathsf|operatorname|textrm|mbox|boldsymbol|bm)$/.test(name)) {
        const [a, j] = arg(s, i);
        i = j;
        out += name.startsWith("text") || name === "mbox" ? a : mathText(a);
      } else if (/^(left|right|big|Big|bigg|Bigg|displaystyle|limits|nolimits)$/.test(name)) {
        // sizes only
      } else if (name === "vec" || name === "hat" || name === "bar" || name === "overline" || name === "dot") {
        const [a, j] = arg(s, i);
        i = j;
        const mark = { vec: "⃗", hat: "̂", bar: "̄", overline: "̅", dot: "̇" }[name];
        out += mathText(a) + mark;
      } else if (name === "binom") {
        const [a, j] = arg(s, i);
        const [b, k] = arg(s, j);
        i = k;
        out += `C(${mathText(a)}, ${mathText(b)})`;
      } else {
        put(SYMBOLS[name] ?? name);
        if (BIG.has(name)) gap = true;
      }
    } else if (c === "^" || c === "_") {
      const [a, j] = arg(s, i + 1);
      i = j;
      const t = mathText(a);
      const map = c === "^" ? SUP : SUB;
      const tight = t.replace(/ /g, "");
      const all = [...tight].every((ch) => map[ch === "−" ? "-" : ch]);
      out += all ? [...tight].map((ch) => map[ch === "−" ? "-" : ch]).join("") : `${c}${t.length > 1 ? `(${t})` : t}`;
    } else if (c === "{" || c === "}") i++;
    else if (c === "~") {
      out += " ";
      i++;
    } else if (c === " " || c === "\n" || c === "\t") i++;
    else {
      put(c === "-" ? "−" : c);
      i++;
    }
  }
  return out.replace(/\s+/g, " ").trim();
}

/** The PDF form of maths: signs the PDF font lacks spelled out. */
export const pdfMath = (t: string) =>
  [...t]
    .map((ch) => PDF_FALLBACK[ch] ?? ch)
    .join("")
    .replace(/ {2,}/g, " ");

// ---------- text ----------

type Both = { pdf: string; html: string };
const DASHES = (t: string) =>
  t.replace(/---/g, "—").replace(/--/g, "–").replace(/``/g, "“").replace(/''/g, "”").replace(/`/g, "‘");
const ESCAPED: Record<string, string> = { "&": "&", "%": "%", $: "$", "#": "#", _: "_", "{": "{", "}": "}", " ": " " };

class Reader {
  notes: string[] = [];
  skipped = new Set<string>();
  constructor(private today: string) {}

  /** Running text with its commands: the PDF form (style switches) and the HTML form. */
  inline(s: string): Both {
    let pdf = "";
    let html = "";
    let i = 0;
    const add = (b: Both) => {
      pdf += b.pdf;
      html += b.html;
    };
    let plain = "";
    const flush = () => {
      if (!plain) return;
      const t = DASHES(plain.replace(/~/g, " ").replace(/\s+/g, " "));
      pdf += t;
      html += esc(t);
      plain = "";
    };
    while (i < s.length) {
      const c = s[i]!;
      if (c === "$") {
        flush();
        const dbl = s[i + 1] === "$";
        const end = s.indexOf(dbl ? "$$" : "$", i + (dbl ? 2 : 1));
        const body = s.slice(i + (dbl ? 2 : 1), end < 0 ? s.length : end);
        i = end < 0 ? s.length : end + (dbl ? 2 : 1);
        const m = mathText(body);
        add({ pdf: pdfMath(m), html: `<span class="m">${esc(m)}</span>` });
        continue;
      }
      if (c === "\\") {
        if (s[i + 1] === "\\") {
          flush();
          add({ pdf: "\n", html: "<br>" });
          i += 2;
          continue;
        }
        if (s[i + 1] === "(") {
          flush();
          const end = s.indexOf("\\)", i + 2);
          const m = mathText(s.slice(i + 2, end < 0 ? s.length : end));
          i = end < 0 ? s.length : end + 2;
          add({ pdf: pdfMath(m), html: `<span class="m">${esc(m)}</span>` });
          continue;
        }
        const e = ESCAPED[s[i + 1] ?? ""];
        if (e !== undefined) {
          plain += e;
          i += 2;
          continue;
        }
        flush();
        const m = /^\\([a-zA-Z]+)\*?/.exec(s.slice(i));
        if (!m) {
          i++;
          continue;
        }
        const name = m[1]!;
        i += m[0].length;
        const styled = (on: string, tag: string) => {
          const [a, j] = arg(s, i);
          i = j;
          const b = this.inline(a);
          add({ pdf: on + b.pdf + on, html: `<${tag}>${b.html}</${tag}>` });
        };
        const keep = () => {
          const [a, j] = arg(s, i);
          i = j;
          add(this.inline(a));
        };
        switch (name) {
          case "textbf":
          case "bf":
            styled(BOLD, "b");
            break;
          case "textit":
          case "emph":
          case "textsl":
          case "it":
            styled(ITALIC, "i");
            break;
          case "texttt":
          case "textsc":
          case "textrm":
          case "textsf":
          case "textnormal":
          case "mbox":
          case "text":
          case "underline":
          case "uline":
            if (name === "underline" || name === "uline") styled("", "u");
            else keep();
            break;
          case "url": {
            const [a, j] = arg(s, i);
            i = j;
            add({ pdf: a, html: `<span class="u">${esc(a)}</span>` });
            break;
          }
          case "href": {
            const [, j] = arg(s, i);
            i = j;
            keep();
            break;
          }
          case "footnote": {
            const [a, j] = arg(s, i);
            i = j;
            const b = this.inline(a);
            this.notes.push(b.pdf);
            const n = this.notes.length;
            add({ pdf: `[${n}]`, html: `<sup title="${esc(b.pdf)}">${n}</sup>` });
            break;
          }
          case "cite": {
            const [a, j] = arg(s, i);
            i = j;
            add({ pdf: `[${a}]`, html: `[${esc(a)}]` });
            break;
          }
          case "ref":
          case "eqref":
          case "pageref": {
            const [a, j] = arg(s, i);
            i = j;
            add({ pdf: a, html: esc(a) });
            break;
          }
          case "label":
          case "index":
          case "vspace":
          case "hspace":
          case "phantom": {
            const [, j] = arg(s, i);
            i = j;
            break;
          }
          case "today":
            add({ pdf: this.today, html: esc(this.today) });
            break;
          case "LaTeX":
            add({ pdf: "LaTeX", html: "LaTeX" });
            break;
          case "TeX":
            add({ pdf: "TeX", html: "TeX" });
            break;
          case "ldots":
          case "dots":
          case "textellipsis":
            add({ pdf: "…", html: "…" });
            break;
          case "copyright":
          case "textcopyright":
            add({ pdf: "©", html: "©" });
            break;
          case "textdegree":
            add({ pdf: "°", html: "°" });
            break;
          case "euro":
            add({ pdf: "€", html: "€" });
            break;
          case "newline":
          case "linebreak":
            add({ pdf: "\n", html: "<br>" });
            break;
          case "noindent":
          case "centering":
          case "raggedright":
          case "raggedleft":
          case "small":
          case "large":
          case "Large":
          case "LARGE":
          case "huge":
          case "Huge":
          case "normalsize":
          case "footnotesize":
          case "scriptsize":
          case "tiny":
          case "medskip":
          case "bigskip":
          case "smallskip":
          case "par":
          case "indent":
          case "hfill":
          case "vfill":
            break;
          default:
            if (SYMBOLS[name]) add({ pdf: pdfMath(SYMBOLS[name]!), html: esc(SYMBOLS[name]!) });
            else {
              this.skipped.add(`\\${name}`);
              if (s[i] === "{") keep();
            }
        }
        continue;
      }
      if (c === "{" || c === "}") {
        i++;
        continue;
      }
      plain += c;
      i++;
    }
    flush();
    return { pdf: pdf.trim(), html: html.trim() };
  }
}

// ---------- blocks ----------

const H_SIZE = [15, 12.5, 11];

/** The environment that starts at `at` ("\begin{name}"): its options text, body and where it ends. */
function env(s: string, at: number, name: string): { head: string; body: string; end: number } {
  const open = `\\begin{${name}}`;
  const close = `\\end{${name}}`;
  let depth = 0;
  let j = at;
  while (j < s.length) {
    const o = s.indexOf(open, j);
    const c = s.indexOf(close, j);
    if (c < 0) return { head: "", body: s.slice(at + open.length), end: s.length };
    if (o >= 0 && o < c) {
      depth++;
      j = o + open.length;
    } else {
      depth--;
      j = c + close.length;
      if (depth === 0) return { head: "", body: s.slice(at + open.length, c), end: j };
    }
  }
  return { head: "", body: s.slice(at + open.length), end: s.length };
}

/** Splits on `sep` outside braces and not escaped. */
function splitTop(s: string, sep: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let last = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === "\\" && s.startsWith(sep, i) === false) {
      i++;
      continue;
    }
    if (s[i] === "{") depth++;
    else if (s[i] === "}") depth--;
    else if (depth === 0 && s.startsWith(sep, i)) {
      out.push(s.slice(last, i));
      last = i + sep.length;
      i += sep.length - 1;
    }
  }
  out.push(s.slice(last));
  return out;
}

/** A list's own items, leaving the items of lists nested in them inside their item. */
function topItems(s: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let at = -1;
  const re = /\\(begin|end)\{(itemize|enumerate|description)\}|\\item\b/g;
  for (let m = re.exec(s); m; m = re.exec(s)) {
    if (m[1] === "begin") depth++;
    else if (m[1] === "end") depth--;
    else if (depth === 0) {
      if (at >= 0) out.push(s.slice(at, m.index));
      at = m.index + 5;
    }
  }
  if (at >= 0) out.push(s.slice(at));
  return out;
}

/** A LaTeX document (or a fragment) as PDF blocks and an HTML preview. */
export function texToDoc(src: string, today: string): TexOut {
  const text = src.replace(/(^|[^\\])%.*$/gm, "$1").replace(/\r/g, "");
  const meta = (k: string) => {
    const at = text.search(new RegExp(`\\\\${k}\\s*\\{`));
    return at < 0 ? "" : arg(text, text.indexOf("{", at))[0];
  };
  const cls = /\\documentclass\s*\[([^\]]*)\]/.exec(text)?.[1] ?? "";
  const size = /12pt/.test(cls) ? 12 : /11pt/.test(cls) ? 11 : 10;
  const paper = /letterpaper/.test(cls) ? "letter" : /a5paper/.test(cls) ? "a5" : "a4";
  const b0 = text.indexOf("\\begin{document}");
  const e0 = text.indexOf("\\end{document}");
  const body =
    b0 >= 0
      ? text.slice(b0 + 16, e0 > b0 ? e0 : undefined)
      : text.replace(/\\(documentclass|usepackage)(\[[^\]]*\])?\{[^}]*\}/g, "");
  const r = new Reader(today);
  const blocks: PdfBlock[] = [];
  const html: string[] = [];
  const counters = [0, 0, 0];
  let eq = 0;
  const title = r.inline(meta("title"));

  const para = (t: string, extra: Partial<Extract<PdfBlock, { type: "text" }>> = {}, tag = "p") => {
    const b = r.inline(t);
    if (!b.pdf) return;
    blocks.push({ type: "text", text: b.pdf, size, ...extra });
    html.push(`<${tag}${extra.align ? ` style="text-align:${extra.align}"` : ""}>${b.html}</${tag}>`);
  };

  const list = (kind: string, inner: string, depth: number) => {
    const items = topItems(inner);
    html.push(kind === "enumerate" ? "<ol>" : "<ul>");
    items.forEach((raw, k) => {
      const t = raw.trimStart();
      const [label, at] = opt(t, 0);
      const rest = t.slice(at);
      const mark = label
        ? r.inline(label).pdf
        : kind === "enumerate"
          ? `${depth % 2 ? String.fromCharCode(97 + k) : k + 1}.`
          : depth % 2
            ? "–"
            : "•";
      // A nested list inside the item is laid out after the item's own text.
      const nest = /\\begin\{(itemize|enumerate|description)\}/.exec(rest);
      const own = nest ? rest.slice(0, nest.index) : rest;
      const b = r.inline(own);
      const pad = depth * 6;
      blocks.push({
        type: "row",
        cols: [pad + 7, 170 - pad - 7],
        cells: [
          [{ type: "text", text: label && kind === "description" ? BOLD + mark + BOLD : mark, size, align: "right" }],
          [{ type: "text", text: b.pdf, size }],
        ],
        gapMm: 2,
      });
      html.push(`<li${label ? ` data-label="${esc(mark)}"` : ""}>${label ? `<b>${esc(mark)}</b> ` : ""}${b.html}`);
      if (nest) {
        const e = env(rest, nest.index, nest[1]!);
        list(nest[1]!, e.body, depth + 1);
      }
      html.push("</li>");
    });
    html.push(kind === "enumerate" ? "</ol>" : "</ul>");
  };

  const table = (spec: string, inner: string) => {
    const aligns = [...spec.replace(/[|@{}\s]|p\{[^}]*\}/g, (m) => (m.startsWith("p") ? "l" : ""))].filter((c) =>
      "lcr".includes(c),
    );
    const ruled = /\|/.test(spec) || /\\hline/.test(inner);
    const rows = splitTop(inner.replace(/\\(hline|toprule|midrule|bottomrule|cline\{[^}]*\})/g, ""), "\\\\")
      .map((row) => splitTop(row, "&").map((c) => r.inline(c.trim())))
      .filter((row) => row.some((c) => c.pdf));
    const n = Math.max(aligns.length, ...rows.map((row) => row.length));
    const cols = Array.from({ length: n }, (_, k) => ({
      align: ({ l: "left", c: "center", r: "right" } as const)[aligns[k] as "l"] ?? ("left" as const),
    }));
    // A rule straight after the first row makes it the heading row.
    const parts = splitTop(inner, "\\\\");
    const head = parts.length > 1 && /^\s*\\(hline|midrule)/.test(parts[1]!);
    const pdfRows = rows.map((row) => Array.from({ length: n }, (_, k) => row[k]?.pdf ?? ""));
    blocks.push({
      type: "table",
      cols,
      head: head ? pdfRows[0] : undefined,
      rows: head ? pdfRows.slice(1) : pdfRows,
      size: size - 0.5,
      lines: ruled ? "#999999" : "",
    });
    html.push(
      `<table class="${ruled ? "ruled" : ""}">${rows
        .map(
          (row, k) =>
            `<tr>${Array.from({ length: n }, (_, c) => `<${head && k === 0 ? "th" : "td"} style="text-align:${cols[c]!.align}">${row[c]?.html ?? ""}</${head && k === 0 ? "th" : "td"}>`).join("")}</tr>`,
        )
        .join("")}</table>`,
    );
  };

  const display = (t: string, numbered: boolean) => {
    const lines = splitTop(t.replace(/\\(nonumber|notag)/g, ""), "\\\\").map((l) => mathText(l.replace(/&/g, " ")));
    for (const m of lines.filter(Boolean)) {
      const no = numbered ? `(${++eq})` : "";
      blocks.push(
        numbered
          ? {
              type: "row",
              cols: [150, 20],
              cells: [
                [{ type: "text", text: pdfMath(m), size: size + 1, align: "center" }],
                [{ type: "text", text: no, size, align: "right" }],
              ],
            }
          : { type: "text", text: pdfMath(m), size: size + 1, align: "center" },
      );
      html.push(`<div class="dm"><span class="m">${esc(m)}</span>${no ? `<span class="no">${no}</span>` : ""}</div>`);
    }
  };

  const walk = (s: string) => {
    let i = 0;
    let buf = "";
    const flush = () => {
      for (const p of buf.split(/\n\s*\n/)) if (p.trim()) para(p.trim());
      buf = "";
    };
    while (i < s.length) {
      const rest = s.slice(i);
      const sec = /^\\(section|subsection|subsubsection)(\*?)\s*/.exec(rest);
      if (sec) {
        flush();
        const lv = ["section", "subsection", "subsubsection"].indexOf(sec[1]!);
        const [t, j] = arg(s, i + sec[0].length);
        i = j;
        let no = "";
        if (!sec[2]) {
          counters[lv]!++;
          for (let k = lv + 1; k < 3; k++) counters[k] = 0;
          no = counters.slice(0, lv + 1).join(".") + "  ";
        }
        const b = r.inline(t);
        blocks.push({ type: "text", text: no + b.pdf, size: H_SIZE[lv]!, bold: true, gap: 4 });
        html.push(`<h${lv + 2}>${esc(no)}${b.html}</h${lv + 2}>`);
        continue;
      }
      if (rest.startsWith("\\paragraph")) {
        flush();
        const [t, j] = arg(s, i + 10);
        i = j;
        buf = `\\textbf{${t}} `;
        continue;
      }
      if (/^\\maketitle\b/.test(rest)) {
        flush();
        i += 10;
        if (title.pdf) {
          blocks.push({ type: "text", text: title.pdf, size: size + 10, bold: true, align: "center" });
          html.push(`<h1>${title.html}</h1>`);
        }
        const au = r.inline(meta("author").replace(/\\and/g, ", "));
        if (au.pdf) {
          blocks.push({ type: "text", text: au.pdf, size: size + 2, align: "center" });
          html.push(`<p class="c au">${au.html}</p>`);
        }
        const hasDate = /\\date\s*\{/.test(text);
        const dt = hasDate ? r.inline(meta("date")) : { pdf: today, html: esc(today) };
        if (dt.pdf) {
          blocks.push({ type: "text", text: dt.pdf, size: size + 1, align: "center" });
          html.push(`<p class="c">${dt.html}</p>`);
        }
        blocks.push({ type: "space", mm: 6 });
        continue;
      }
      if (/^\\(newpage|clearpage|pagebreak)\b/.test(rest)) {
        flush();
        i += /^\\[a-z]+/.exec(rest)![0].length;
        blocks.push({ type: "break" });
        html.push('<hr class="pb">');
        continue;
      }
      if (/^\\(hrule|rule\{[^}]*\}\{[^}]*\})/.test(rest)) {
        flush();
        i += /^\\(hrule|rule\{[^}]*\}\{[^}]*\})/.exec(rest)![0].length;
        blocks.push({ type: "rule" });
        html.push("<hr>");
        continue;
      }
      if (rest.startsWith("\\[") || rest.startsWith("$$")) {
        flush();
        const close = rest.startsWith("\\[") ? "\\]" : "$$";
        const e = s.indexOf(close, i + 2);
        display(s.slice(i + 2, e < 0 ? s.length : e), false);
        i = e < 0 ? s.length : e + 2;
        continue;
      }
      const be = /^\\begin\{([a-zA-Z*]+)\}/.exec(rest);
      if (be) {
        flush();
        const name = be[1]!;
        const e = env(s, i, name);
        i = e.end;
        let inner = e.body;
        switch (name.replace("*", "")) {
          case "itemize":
          case "enumerate":
          case "description":
            list(name, inner, 0);
            break;
          case "tabular":
          case "tabularx": {
            if (name === "tabularx") inner = inner.slice(arg(inner, 0)[1]);
            const [spec, j] = arg(inner, 0);
            table(spec, inner.slice(j));
            break;
          }
          case "equation":
          case "align":
          case "gather":
          case "multline":
          case "eqnarray":
            display(inner, !name.endsWith("*"));
            break;
          case "displaymath":
          case "math":
            display(inner, false);
            break;
          case "quote":
          case "quotation":
          case "verse": {
            const b = r.inline(inner.trim());
            blocks.push({
              type: "row",
              cols: [10, 160],
              cells: [[], [{ type: "text", text: b.pdf, size, color: "#444444" }]],
            });
            html.push(`<blockquote>${b.html}</blockquote>`);
            break;
          }
          case "abstract": {
            blocks.push({ type: "text", text: "Abstract", size, bold: true, align: "center" });
            const b = r.inline(inner.trim());
            blocks.push({
              type: "row",
              cols: [12, 146, 12],
              cells: [[], [{ type: "text", text: b.pdf, size: size - 0.5 }], []],
            });
            html.push(`<div class="abs"><b>Abstract</b><p>${b.html}</p></div>`);
            break;
          }
          case "verbatim":
          case "lstlisting":
          case "minted": {
            const code = (name === "minted" ? inner.slice(arg(inner, 0)[1]) : inner).replace(/^\n|\n\s*$/g, "");
            blocks.push({
              type: "row",
              cols: [170],
              cells: [[{ type: "text", text: code, size: size - 1.5 }]],
              fill: "#f2f2f2",
              padMm: 2,
            });
            html.push(`<pre>${esc(code)}</pre>`);
            break;
          }
          case "center":
          case "flushleft":
          case "flushright":
          case "table":
          case "figure":
          case "minipage": {
            const cap = /\\caption\s*\{/.exec(inner);
            let caption = "";
            if (cap) {
              const [c, j] = arg(inner, cap.index + cap[0].length - 1);
              caption = c;
              inner = inner.slice(0, cap.index) + inner.slice(j);
            }
            if (/\\includegraphics/.test(inner)) r.skipped.add("\\includegraphics");
            inner = inner.replace(/\\includegraphics(\[[^\]]*\])?\{[^}]*\}/g, "");
            if (name === "minipage") inner = inner.slice(arg(inner, opt(inner, 0)[1])[1]);
            const at = blocks.length;
            walk(inner);
            if (name === "center") for (const b of blocks.slice(at)) if (b.type === "text") b.align = "center";
            if (name === "flushright") for (const b of blocks.slice(at)) if (b.type === "text") b.align = "right";
            if (caption) {
              const c = r.inline(caption);
              const kind = name === "figure" ? "Figure" : "Table";
              blocks.push({ type: "text", text: `${BOLD}${kind}:${BOLD} ${c.pdf}`, size: size - 0.5, align: "center" });
              html.push(`<p class="c cap"><b>${kind}:</b> ${c.html}</p>`);
            }
            break;
          }
          default:
            r.skipped.add(`\\begin{${name}}`);
            walk(inner);
        }
        continue;
      }
      if (
        /^\\(documentclass|usepackage|title|author|date|newcommand|renewcommand|setlength|pagestyle|thispagestyle|geometry|bibliographystyle|tableofcontents)\b/.test(
          rest,
        )
      ) {
        flush();
        const m = /^\\[a-zA-Z]+\*?/.exec(rest)![0];
        let j = i + m.length;
        j = opt(s, j)[1];
        while (s[j] === "{" || (s[j] === " " && s[j + 1] === "{")) j = arg(s, j)[1];
        if (/tableofcontents|newcommand|renewcommand/.test(m)) r.skipped.add(m);
        i = j;
        continue;
      }
      buf += s[i];
      i++;
    }
    flush();
  };
  walk(body);

  if (r.notes.length) {
    blocks.push({ type: "space", mm: 4 }, { type: "rule", color: "#999999" });
    html.push('<hr class="fn">');
    r.notes.forEach((n, k) => {
      blocks.push({ type: "text", text: `${k + 1}. ${n}`, size: size - 1.5 });
      html.push(`<p class="fn">${k + 1}. ${esc(n.replace(/[]/g, ""))}</p>`);
    });
  }
  const plainTitle = title.pdf.replace(/[]/g, "");
  return { title: plainTitle, blocks, html: html.join("\n"), skipped: [...r.skipped].sort(), size, paper };
}
