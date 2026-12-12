import { ToolError, type ToolDef } from "../../core/types";
import { cite, type Source, type Style } from "../_lib/cite";

type Opt = { to: string; sort: boolean };
type Value = { text: string; bare: boolean };
export type Entry = { type: string; key: string; fields: Map<string, Value> };

const ORDER = [
  "author",
  "editor",
  "title",
  "booktitle",
  "journal",
  "year",
  "month",
  "volume",
  "number",
  "pages",
  "publisher",
  "address",
  "edition",
  "howpublished",
  "organization",
  "school",
  "institution",
  "doi",
  "url",
  "urldate",
  "isbn",
  "issn",
  "note",
];
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** Reads @type{key, field = {value} # "more", …}. Skips @comment, @preamble and @string. */
export function parseBib(src: string): Entry[] {
  const s = String(src ?? "");
  const out: Entry[] = [];
  let i = 0;
  const ws = () => {
    while (i < s.length && /\s/.test(s[i]!)) i++;
  };
  /** From an opening { (or "), to just past its partner, honouring nested braces. */
  const group = (open: string): string => {
    const close = open === "{" ? "}" : '"';
    let depth = 0;
    const start = ++i;
    for (; i < s.length; i++) {
      const c = s[i]!;
      if (c === "\\") i++;
      else if (c === "{") depth++;
      else if (c === "}" && depth > 0) depth--;
      else if (c === close && depth === 0) return s.slice(start, i++);
    }
    throw new ToolError("An entry or a value isn't closed: check its braces.");
  };
  while ((i = s.indexOf("@", i)) >= 0) {
    i++;
    const type = /^[A-Za-z]+/.exec(s.slice(i, i + 40))?.[0]?.toLowerCase();
    if (!type) continue;
    i += type.length;
    ws();
    const open = s[i];
    if (open !== "{" && open !== "(") continue;
    const close = open === "{" ? "}" : ")";
    if (type === "comment" || type === "preamble" || type === "string") {
      if (open === "{") group("{");
      else i = s.indexOf(")", i) + 1 || s.length;
      continue;
    }
    i++;
    ws();
    const k = /^[^,\s}{)]*/.exec(s.slice(i, i + 300))![0];
    i += k.length;
    ws();
    if (s[i] === ",") i++;
    const fields = new Map<string, Value>();
    for (;;) {
      ws();
      while (s[i] === ",") {
        i++;
        ws();
      }
      if (i >= s.length) throw new ToolError(`The entry ${k || type} isn't closed: add the last }.`);
      if (s[i] === close) {
        i++;
        break;
      }
      const name = /^[A-Za-z][\w\-:.]*/.exec(s.slice(i, i + 60))?.[0];
      if (!name) throw new ToolError(`Can't read a field in ${k || type} near "${s.slice(i, i + 20)}".`);
      i += name.length;
      ws();
      if (s[i] !== "=") throw new ToolError(`The field ${name} in ${k || type} needs "=" and a value.`);
      i++;
      const parts: Value[] = [];
      for (;;) {
        ws();
        const c = s[i];
        if (c === "{" || c === '"') parts.push({ text: group(c), bare: false });
        else {
          const w = /^[\w\-.:/]+/.exec(s.slice(i, i + 200))?.[0];
          if (!w) throw new ToolError(`The field ${name} in ${k || type} has no value.`);
          i += w.length;
          parts.push({ text: w, bare: true });
        }
        ws();
        if (s[i] !== "#") break;
        i++;
      }
      const text = parts
        .map((p) => p.text)
        .join("")
        .replace(/\s+/g, " ")
        .trim();
      if (text) fields.set(name.toLowerCase(), { text, bare: parts.length === 1 && parts[0]!.bare });
    }
    out.push({ type, key: k, fields });
    if (out.length > 2000) throw new ToolError("Up to 2,000 entries at a time.");
  }
  return out;
}

const ACCENT: Record<string, string> = { "`": "̀", "'": "́", "^": "̂", "~": "̃", '"': "̈", "=": "̄", ".": "̇" };
/** {\"u} → ü, \'{e} → é, {Braces} → Braces; keeps a whole-name {Organisation} for the author parser. */
export const unlatex = (t: string) =>
  t
    .replace(/\{?\\([`'^~"=.])\s*\{?([A-Za-z])\}?\}?/g, (_, a: string, ch: string) =>
      (ch + ACCENT[a]!).normalize("NFC"),
    )
    .replace(/\\&/g, "&")
    .replace(/--/g, "–")
    .replace(/[{}]/g, "");

function toSource(e: Entry): Source {
  const f = (k: string) => e.fields.get(k)?.text ?? "";
  const authors = (f("author") || f("editor"))
    .split(/\s+and\s+/i)
    .map((a) => (/^\{[^{}]*\}$/.test(a.trim()) ? a.trim() : unlatex(a)))
    .join("\n");
  const mRaw = f("month").toLowerCase().slice(0, 3);
  const m = /^\d+$/.test(f("month")) ? +f("month") : MONTHS.indexOf(mRaw) + 1;
  const year = /\d{4}/.exec(f("year"))?.[0] ?? "";
  const url = f("url") || /\\url\{([^}]+)\}/.exec(f("howpublished"))?.[1] || "";
  const kind =
    e.type === "book"
      ? "book"
      : ["article", "inproceedings", "incollection", "conference"].includes(e.type)
        ? "article"
        : url
          ? "website"
          : f("publisher")
            ? "book"
            : "article";
  return {
    kind,
    authors,
    date: year && m >= 1 && m <= 12 ? `${year}-${String(m).padStart(2, "0")}` : year,
    title: unlatex(f("title")),
    container: unlatex(
      f("journal") || f("booktitle") || f("organization") || f("howpublished").replace(/\\url\{[^}]*\}/, ""),
    ),
    volume: f("volume"),
    issue: f("number"),
    pages: f("pages"),
    publisher: unlatex(f("publisher") || f("school") || f("institution")),
    edition: unlatex(f("edition")),
    doi: f("doi"),
    url,
    accessed: /^\d{4}-\d{2}-\d{2}$/.test(f("urldate")) ? f("urldate") : "",
  };
}

function format(e: Entry) {
  const names = [...e.fields.keys()].sort(
    (a, b) => (ORDER.indexOf(a) + 1 || 99) - (ORDER.indexOf(b) + 1 || 99) || a.localeCompare(b),
  );
  const w = Math.max(0, ...names.map((n) => n.length));
  const lines = names.map((n) => {
    const v = e.fields.get(n)!;
    const text = n === "pages" ? v.text.replace(/\s*-+\s*/g, "--") : v.text;
    return `  ${n.padEnd(w)} = ${v.bare && /^(\d+|[a-z]{3})$/i.test(text) ? text : `{${text}}`}`;
  });
  return `@${e.type}{${e.key}${lines.length ? `,\n${lines.join(",\n")}` : ""}\n}`;
}

// Checks: messy input with mixed case, quotes, a # join and "737-738" comes out aligned with pages 737--738; the same
// entry in APA reads "Watson, J. D., & Crick, F. H. C. (1953). …"; IEEE numbers the list in order.
const def: ToolDef<string, string, Opt> = {
  id: "bibtex-formatter",
  name: "BibTeX Formatter",
  category: "Student",
  template: "text",
  keywords: [
    "bibtex formatter",
    "bibtex cleaner",
    "bib file",
    "latex references",
    "bibtex to apa",
    "bibliography formatter",
  ],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Tidy a .bib file (fields in a sensible order, aligned, braces everywhere, page ranges with --, duplicates dropped), or turn it into a reference list in APA, MLA, Chicago, Harvard or IEEE.",
  options: {
    defaults: { to: "bibtex", sort: false },
    fields: [
      {
        key: "to",
        label: "Output",
        type: "select",
        choices: [
          ["bibtex", "Clean BibTeX"],
          ["apa", "APA 7"],
          ["mla", "MLA 9"],
          ["chicago", "Chicago 18"],
          ["harvard", "Harvard"],
          ["ieee", "IEEE"],
        ],
      },
      { key: "sort", label: "Sort by key", type: "toggle", when: (o) => o.to === "bibtex" },
    ],
  },
  async run(text, o) {
    const all = parseBib(text);
    if (!all.length) throw new ToolError("No BibTeX entries found. They start like @article{key, …}.");
    const seen = new Set<string>();
    const list = all.filter((e) => !e.key || (seen.has(e.key) ? false : (seen.add(e.key), true)));
    const dropped = all.length - list.length;
    if (o.to === "bibtex") {
      const sorted = o.sort ? [...list].sort((a, b) => a.key.localeCompare(b.key)) : list;
      return `${dropped ? `% Dropped ${dropped} duplicate entr${dropped === 1 ? "y" : "ies"}\n\n` : ""}${sorted.map(format).join("\n\n")}`;
    }
    if (!["apa", "mla", "chicago", "harvard", "ieee"].includes(o.to)) throw new ToolError("Pick an output.");
    const refs = list.map((e) => {
      try {
        return cite(o.to as Style, toSource(e)).ref.replace(/[\uE000\uE001]/g, "");
      } catch (err) {
        if (err instanceof ToolError) return `(${e.key || e.type}: ${err.message})`;
        throw err;
      }
    });
    return o.to === "ieee"
      ? refs.map((r, i) => r.replace(/^\[1\]/, `[${i + 1}]`)).join("\n")
      : refs.sort((a, b) => a.localeCompare(b)).join("\n\n");
  },
  examples: [
    {
      name: "tidy a messy entry",
      input:
        '@ARTICLE{watson1953, Title="Molecular structure of " # "nucleic acids", AUTHOR = {Watson, James D. and Crick, Francis H. C.}, journal={Nature},year=1953, month=apr, pages = "737-738", volume={171}, number={4356}, note = {} }',
      expect:
        "@article{watson1953,\n  author  = {Watson, James D. and Crick, Francis H. C.},\n  title   = {Molecular structure of nucleic acids},\n  journal = {Nature},\n  year    = 1953,\n  month   = apr,\n  volume  = {171},\n  number  = {4356},\n  pages   = {737--738}\n}",
    },
    {
      name: "to APA",
      input:
        "@article{w, author={Watson, James D. and Crick, Francis H. C.}, title={Molecular structure of nucleic acids}, journal={Nature}, year={1953}, volume={171}, number={4356}, pages={737--738}, doi={10.1038/171737a0}}",
      opts: { to: "apa" },
      expect:
        "Watson, J. D., & Crick, F. H. C. (1953). Molecular structure of nucleic acids. Nature, 171(4356), 737–738. https://doi.org/10.1038/171737a0",
    },
    {
      name: "IEEE numbers in order, accents decoded",
      input:
        '@book{b, author={M{\\"u}ller, Hans}, title={Optik}, publisher={Springer}, year=2001}\n@misc{c, author={{NASA}}, title={Mars facts}, howpublished={\\url{https://mars.nasa.gov}}, year=2024}',
      opts: { to: "ieee" },
      expect:
        "[1] H. Müller, Optik. Springer, 2001.\n[2] NASA, “Mars facts.” [Online]. Available: https://mars.nasa.gov",
    },
    {
      name: "edge: duplicates dropped and sorted",
      input: "@book{zed, title={Z}}\n@book{abc, title={A}}\n@book{zed, title={Z again}}",
      opts: { sort: true },
      expect: "% Dropped 1 duplicate entry\n\n@book{abc,\n  title = {A}\n}\n\n@book{zed,\n  title = {Z}\n}",
    },
    { name: "invalid: unclosed", input: "@book{x, title={Open", error: "isn't closed" },
    { name: "invalid: not BibTeX", input: "just some notes", error: "No BibTeX entries" },
  ],
};
export default def;
