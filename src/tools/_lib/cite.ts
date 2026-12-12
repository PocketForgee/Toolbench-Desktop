// Reference lists in APA 7, MLA 9, Chicago 18 (bibliography), Harvard (Cite Them Right) and IEEE, built from one
// source record. Italics are marked with \uE000…\uE001 so the same string gives plain text and HTML.
import { ToolError, type Example, type OptionField, type PreviewBox, type ToolDef } from "../../core/types";

export type Kind = "book" | "article" | "website";
export type Style = "apa" | "mla" | "chicago" | "harvard" | "ieee";
export interface Source {
  kind: Kind;
  authors: string;
  date: string;
  title: string;
  container: string;
  volume: string;
  issue: string;
  pages: string;
  publisher: string;
  edition: string;
  doi: string;
  url: string;
  accessed: string;
}
type Person = { last: string; given: string[] } | { org: string };

const I = (s: string) => (s ? `\uE000${s}\uE001` : "");
const plain = (s: string) => s.replace(/[\uE000\uE001]/g, "");
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
export const html = (s: string) =>
  esc(s)
    .replace(/\uE000/g, "<i>")
    .replace(/\uE001/g, "</i>");
/** Ends with a full stop unless it already ends with one, or with ? or !. */
const dot = (s: string) => (!s || /[.?!][\uE001"”’]?$/.test(s) ? s : `${s}.`);
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const MLA_MON = ["Jan.", "Feb.", "Mar.", "Apr.", "May", "June", "July", "Aug.", "Sept.", "Oct.", "Nov.", "Dec."];
const IEEE_MON = ["Jan.", "Feb.", "Mar.", "Apr.", "May", "Jun.", "Jul.", "Aug.", "Sep.", "Oct.", "Nov.", "Dec."];

/** "Smith, John R." or "John R. Smith"; "{World Health Organization}" or a single word is an organisation. */
export function people(text: string): Person[] {
  return String(text ?? "")
    .split(/\n|;|\s+and\s+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 100)
    .map((s): Person => {
      if (/^\{.*\}$/.test(s)) return { org: s.slice(1, -1).trim() };
      const comma = s.indexOf(",");
      const split = (g: string) => g.split(/[\s.]+/).filter(Boolean);
      if (comma > 0) return { last: s.slice(0, comma).trim(), given: split(s.slice(comma + 1)) };
      const w = s.split(/\s+/);
      if (w.length === 1) return { org: s };
      return { last: w.at(-1)!, given: split(w.slice(0, -1).join(" ")) };
    });
}
const initials = (g: string[], gap = " ") =>
  g
    .map((x) =>
      x
        .split("-")
        .filter(Boolean)
        .map((p) => `${p[0]!.toUpperCase()}.`)
        .join("-"),
    )
    .join(gap);
const full = (g: string[]) => g.map((x) => (x.length === 1 ? `${x}.` : x)).join(" ");
const lastOf = (p: Person) => ("org" in p ? p.org : p.last);
const lastFirst = (p: Person) => ("org" in p ? p.org : `${p.last}${p.given.length ? `, ${full(p.given)}` : ""}`);
const firstLast = (p: Person) => ("org" in p ? p.org : `${full(p.given)} ${p.last}`.trim());

type When = { y: number; m?: number; d?: number } | null;
export function when(s: string, what = "date"): When {
  const t = String(s ?? "").trim();
  if (!t || /^n\.?\s?d\.?$/i.test(t)) return null;
  const m = /^(\d{4})(?:-(\d{1,2})(?:-(\d{1,2}))?)?$/.exec(t);
  if (!m) throw new ToolError(`Write the ${what} as a year (2024), or like 2024-03-15.`);
  const [y, mo, d] = [+m[1]!, m[2] ? +m[2] : undefined, m[3] ? +m[3] : undefined];
  if ((mo !== undefined && (mo < 1 || mo > 12)) || (d !== undefined && (d < 1 || d > 31)))
    throw new ToolError(`That ${what} isn't a real date.`);
  return { y, m: mo, d };
}
const ord = (e: string) => {
  const n = parseInt(e, 10);
  if (!Number.isFinite(n)) return e;
  const s = n % 100 >= 11 && n % 100 <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th");
  return `${n}${s}`;
};
const pagesOf = (p: string) => p.trim().replace(/\s*[-–—]+\s*/g, "–");
const doiOf = (d: string) => d.trim().replace(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)/i, "");
const link = (s: Source) => (s.doi.trim() ? `https://doi.org/${doiOf(s.doi)}` : s.url.trim());
const noProto = (u: string) => u.replace(/^https?:\/\//, "");

/** A list joined the way each style wants: "A, B, & C", "A, B and C". */
function join(xs: string[], and: string, serial: boolean, comma2 = serial && and === "&") {
  if (xs.length <= 1) return xs.join("");
  if (xs.length === 2) return `${xs[0]}${comma2 ? "," : ""} ${and} ${xs[1]}`;
  return `${xs.slice(0, -1).join(", ")}${serial ? "," : ""} ${and} ${xs.at(-1)}`;
}

export function cite(style: Style, src: Source): { ref: string; inText: string } {
  const s: Source = Object.fromEntries(
    Object.entries(src).map(([k, v]) => [k, String(v ?? "").trim()]),
  ) as unknown as Source;
  if (!s.title) throw new ToolError("Add the title.");
  if (!["book", "article", "website"].includes(s.kind)) throw new ToolError("Pick a source type.");
  const au = people(s.authors);
  const dt = when(s.date, "publication date");
  const acc = s.kind === "website" ? when(s.accessed, "date you accessed it") : null;
  const year = dt ? String(dt.y) : "";
  const pages = pagesOf(s.pages);
  const ed = s.edition && !/^1(st)?$/i.test(s.edition) ? ord(s.edition) : "";
  const first = au[0];

  if (style === "apa") {
    const name = (p: Person) => ("org" in p ? p.org : `${p.last}${p.given.length ? `, ${initials(p.given)}` : ""}`);
    const names = au.length > 20 ? [...au.slice(0, 19).map(name), `. . . ${name(au.at(-1)!)}`] : au.map(name);
    const authors = au.length > 20 ? names.join(", ") : join(names, "&", true);
    const date = !dt
      ? "(n.d.)."
      : s.kind === "website" && dt.m
        ? `(${dt.y}, ${MONTHS[dt.m - 1]}${dt.d ? ` ${dt.d}` : ""}).`
        : `(${dt.y}).`;
    const title = s.kind === "article" ? dot(s.title) : `${I(s.title)}${ed ? ` (${ed} ed.)` : ""}.`;
    const head = au.length ? `${dot(authors)} ${date} ${title}` : `${title} ${date}`;
    const tail =
      s.kind === "book"
        ? dot(s.publisher)
        : s.kind === "article"
          ? `${I(s.container)}${s.volume ? `, ${I(s.volume)}` : ""}${s.issue ? `(${s.issue})` : ""}${pages ? `, ${pages}` : ""}.`
          : s.container && s.container !== (first ? lastOf(first) : "")
            ? dot(s.container)
            : "";
    const ref = [head, tail.replace(/^\.$/, ""), link(s)].filter(Boolean).join(" ");
    const who = !au.length
      ? `${I(s.title.split(/\s+/).slice(0, 4).join(" "))}`
      : au.length === 1
        ? lastOf(first!)
        : au.length === 2
          ? `${lastOf(au[0]!)} & ${lastOf(au[1]!)}`
          : `${lastOf(first!)} et al.`;
    return { ref, inText: `(${who}, ${year || "n.d."})` };
  }

  if (style === "mla") {
    const authors = !au.length
      ? ""
      : au.length === 1
        ? lastFirst(first!)
        : au.length === 2
          ? `${lastFirst(au[0]!)}, and ${firstLast(au[1]!)}`
          : `${lastFirst(first!)}, et al`;
    const date = dt ? `${dt.d ? `${dt.d} ` : ""}${dt.m ? `${MLA_MON[dt.m - 1]} ` : ""}${dt.y}` : "";
    const quoted = `“${dot(s.title)}”`;
    const parts: string[] = [];
    if (s.kind === "book") {
      parts.push(`${I(s.title)}.`);
      const pub = [ed && `${ed} ed.`, s.publisher, date].filter(Boolean).join(", ");
      if (pub) parts.push(dot(pub));
    } else {
      parts.push(quoted);
      const where =
        s.kind === "article"
          ? [
              I(s.container),
              s.volume && `vol. ${s.volume}`,
              s.issue && `no. ${s.issue}`,
              date,
              pages && (/–/.test(pages) ? `pp. ${pages}` : `p. ${pages}`),
            ]
          : [I(s.container), date];
      const l = link(s);
      parts.push(dot([...where, l && (s.doi ? l : noProto(l))].filter(Boolean).join(", ")));
      if (acc) parts.push(`Accessed ${acc.d ? `${acc.d} ` : ""}${acc.m ? `${MLA_MON[acc.m - 1]} ` : ""}${acc.y}.`);
    }
    const ref = [authors && dot(authors), ...parts].filter(Boolean).join(" ");
    const who = !au.length
      ? `“${s.title.split(/\s+/).slice(0, 3).join(" ")}”`
      : au.length === 2
        ? `${lastOf(au[0]!)} and ${lastOf(au[1]!)}`
        : au.length > 2
          ? `${lastOf(first!)} et al.`
          : lastOf(first!);
    return { ref, inText: `(${who}${pages ? ` ${pages.split("–")[0]}` : ""})` };
  }

  if (style === "chicago") {
    const shown = au.length > 6 ? au.slice(0, 3) : au;
    const names = shown.map((p, i) => (i ? firstLast(p) : lastFirst(p)));
    const authors = au.length > 6 ? `${names.join(", ")}, et al` : join(names, "and", true, true);
    const quoted = `“${dot(s.title)}”`;
    const date = dt ? `${dt.m ? `${MONTHS[dt.m - 1]} ` : ""}${dt.d ? `${dt.d}, ` : ""}${dt.y}` : "";
    let body: string;
    if (s.kind === "book")
      body = [`${I(s.title)}.`, ed && `${ed} ed.`, dot([s.publisher, year].filter(Boolean).join(", "))]
        .filter(Boolean)
        .join(" ");
    else if (s.kind === "article")
      body = `${quoted} ${I(s.container)}${s.volume ? ` ${s.volume}` : ""}${s.issue ? `, no. ${s.issue}` : ""}${date ? ` (${dt!.m ? `${MONTHS[dt!.m - 1]} ` : ""}${dt!.y})` : ""}${pages ? `: ${pages}` : ""}.`;
    else
      body = [
        quoted,
        s.container && dot(s.container),
        date ? `${date}.` : acc ? `Accessed ${MONTHS[(acc.m ?? 1) - 1]} ${acc.d ?? 1}, ${acc.y}.` : "",
      ]
        .filter(Boolean)
        .join(" ");
    const l = link(s);
    const ref = [authors && dot(authors), body, l && `${l}.`].filter(Boolean).join(" ");
    const w = s.title.split(/\s+/);
    const short = (w.length <= 5 ? w : w.slice(0, 4)).join(" ").replace(/[.:,;]$/, "");
    const tag = s.kind === "book" ? `${I(short)}.` : `“${dot(short)}”`;
    return {
      ref,
      inText: `${au.length ? `${au.length > 3 ? `${lastOf(first!)} et al.` : join(au.map(lastOf), "and", false)}, ` : ""}${tag}`,
    };
  }

  if (style === "harvard") {
    const name = (p: Person) => ("org" in p ? p.org : `${p.last}${p.given.length ? `, ${initials(p.given, "")}` : ""}`);
    const authors = au.length >= 4 ? `${name(first!)} et al.` : join(au.map(name), "and", false);
    const yr = `(${year || "no date"})`;
    const l = link(s);
    let body: string;
    if (s.kind === "book")
      body = `${I(s.title)}.${ed ? ` ${ed} edn.` : ""}${s.publisher ? ` ${dot(s.publisher)}` : ""}`;
    else if (s.kind === "article")
      body = `‘${s.title}’, ${I(s.container)}${s.volume ? `, ${s.volume}` : ""}${s.issue ? `(${s.issue})` : ""}${pages ? `, ${/–/.test(pages) ? "pp." : "p."} ${pages}` : ""}.`;
    else body = `${I(s.title)}.`;
    const avail = l
      ? ` Available at: ${l}${acc ? ` (Accessed: ${acc.d ?? 1} ${MONTHS[(acc.m ?? 1) - 1]} ${acc.y})` : ""}.`
      : "";
    const ref =
      `${au.length ? `${authors} ${yr}` : `${body.replace(/\.$/, "")} ${yr}`}${au.length ? ` ${body}` : "."}${avail}`.replace(
        /\.\./g,
        ".",
      );
    const who = !au.length
      ? I(s.title)
      : au.length >= 4
        ? `${lastOf(first!)} et al.`
        : join(au.map(lastOf), "and", false);
    return { ref, inText: `(${who}, ${year || "no date"})` };
  }

  // IEEE
  const name = (p: Person) => ("org" in p ? p.org : `${initials(p.given)} ${p.last}`.trim());
  const authors = au.length > 6 ? `${name(first!)} et al.` : join(au.map(name), "and", au.length > 2);
  const mon = dt?.m ? `${IEEE_MON[dt.m - 1]} ` : "";
  let body: string;
  if (s.kind === "book")
    body = `${I(s.title)}${ed ? `, ${ed} ed` : ""}. ${dot([s.publisher, year].filter(Boolean).join(", "))}`;
  else if (s.kind === "article") {
    const bits = [
      I(s.container),
      s.volume && `vol. ${s.volume}`,
      s.issue && `no. ${s.issue}`,
      pages && (/–/.test(pages) ? `pp. ${pages}` : `p. ${pages}`),
      dt && `${mon}${dt.y}`,
    ];
    body = `“${s.title},” ${bits.filter(Boolean).join(", ")}${s.doi ? `, doi: ${doiOf(s.doi)}` : ""}.`;
  } else {
    const a = acc ? `Accessed: ${acc.m ? `${IEEE_MON[acc.m - 1]} ` : ""}${acc.d ? `${acc.d}, ` : ""}${acc.y}. ` : "";
    body = `“${s.title}.” ${s.container ? `${dot(s.container)} ` : ""}${a}[Online]. Available: ${s.url || link(s)}`;
  }
  const ref = `[1] ${authors ? `${authors}, ` : ""}${body}${s.kind === "book" && link(s) ? ` [Online]. Available: ${link(s)}` : s.kind === "article" && !s.doi && s.url ? ` [Online]. Available: ${s.url}` : ""}`;
  return { ref, inText: "[1]" };
}

export const BLANK: Source = {
  kind: "book",
  authors: "",
  date: "",
  title: "",
  container: "",
  volume: "",
  issue: "",
  pages: "",
  publisher: "",
  edition: "",
  doi: "",
  url: "",
  accessed: "",
};

const FIELDS: OptionField[] = [
  {
    key: "kind",
    label: "Source",
    type: "segmented",
    choices: [
      ["book", "Book"],
      ["article", "Journal article"],
      ["website", "Web page"],
    ],
  },
  {
    key: "authors",
    label: "Authors, one per line (Last, First)",
    type: "text",
    multiline: true,
    hint: "Put an organisation in braces: {World Health Organization}",
  },
  { key: "date", label: "Published (2024 or 2024-03-15)", type: "text" },
  { key: "title", label: "Title", type: "text" },
  { key: "container", label: "Journal or website name", type: "text", when: (o) => o.kind !== "book" },
  { key: "volume", label: "Volume", type: "text", when: (o) => o.kind === "article" },
  { key: "issue", label: "Issue", type: "text", when: (o) => o.kind === "article" },
  { key: "pages", label: "Pages", type: "text", when: (o) => o.kind === "article" },
  { key: "publisher", label: "Publisher", type: "text", when: (o) => o.kind === "book" },
  { key: "edition", label: "Edition", type: "text", when: (o) => o.kind === "book" },
  { key: "doi", label: "DOI", type: "text", when: (o) => o.kind !== "website" },
  { key: "url", label: "URL", type: "text" },
  { key: "accessed", label: "Accessed (2026-12-12)", type: "text", when: (o) => o.kind === "website" },
];
const NAMES: Record<Style, string> = {
  apa: "APA 7th edition",
  mla: "MLA 9th edition",
  chicago: "Chicago 18th edition (bibliography)",
  harvard: "Harvard (Cite Them Right)",
  ieee: "IEEE",
};

/** One citation tool: the same form, one style. */
export function citeTool(
  style: Style,
  meta: { id: string; name: string; keywords: string[]; examples: Example<null, string, Source>[] },
): ToolDef<null, string, Source> {
  const label = style === "chicago" ? "Short note" : "In text";
  return {
    id: meta.id,
    name: meta.name,
    category: "Student",
    template: "generator",
    keywords: meta.keywords,
    io: { in: "none", out: "text" },
    platforms: ["windows", "android"],
    about: `A reference in ${NAMES[style]} style for a book, journal article or web page, with the matching ${label.toLowerCase()} citation. Italics show in the preview; paste with formatting from there.`,
    options: {
      defaults: {
        ...BLANK,
        kind: "article",
        authors: "Watson, James D.\nCrick, Francis H. C.",
        date: "1953-04-25",
        title: "Molecular structure of nucleic acids",
        container: "Nature",
        volume: "171",
        issue: "4356",
        pages: "737-738",
        doi: "10.1038/171737a0",
      },
      fields: FIELDS,
    },
    async run(_, o) {
      const c = cite(style, o);
      return `${plain(c.ref)}\n\n${label}: ${plain(c.inText)}`;
    },
    preview(_, o): PreviewBox[] {
      const c = cite(style, o);
      return [
        {
          style: { width: "100%", minHeight: "120px" },
          label: "Formatted",
          doc: `<!DOCTYPE html><meta charset="utf-8"><body style="margin:16px;background:#fff;color:#111;font:16px/1.6 Georgia,serif"><p style="padding-left:2em;text-indent:-2em;margin:0 0 12px">${html(c.ref)}</p><p style="margin:0;color:#444">${label}: ${html(c.inText)}</p></body>`,
        },
      ];
    },
    examples: meta.examples,
  };
}
