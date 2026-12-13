import { ToolError, type ToolDef } from "../../core/types";
import type { PdfBlock, PdfDoc } from "../../core/pdfdoc";
import { safeName } from "../_lib/docpdf";

type Opt = {
  name: string;
  contact: string;
  date: string;
  to: string;
  company: string;
  role: string;
  source: string;
  why: string;
  skills: string;
  proof: string;
  tone: string;
  closing: string;
};

const s = (v: unknown, max = 1500) =>
  String(v ?? "")
    .replace(/\r/g, "")
    .trim()
    .slice(0, max);

/** The letter's parts: header lines, greeting, paragraphs and sign-off. */
export function letter(o: Opt) {
  const name = s(o.name, 80);
  const role = s(o.role, 100);
  const company = s(o.company, 100);
  if (!name) throw new ToolError("Add your name.");
  if (!role || !company) throw new ToolError("Add the role and the company you're applying to.");
  const formal = o.tone === "formal";
  const to = s(o.to, 80);
  const greet = to ? `Dear ${to},` : formal ? "Dear Hiring Manager," : `Dear ${company} team,`;
  const skills = s(o.skills)
    .split(/\n|;/)
    .map((x) => x.trim().replace(/[.]$/, ""))
    .filter(Boolean)
    .slice(0, 5);
  const list = skills.length > 1 ? `${skills.slice(0, -1).join(", ")} and ${skills.at(-1)}` : (skills[0] ?? "");
  const source = s(o.source, 120);
  const paras = [
    formal
      ? `I am writing to apply for the ${role} position at ${company}${source ? `, which I saw on ${source}` : ""}.`
      : `I'd love to join ${company} as ${/^[aeiou]/i.test(role) ? "an" : "a"} ${role}${source ? ` (I found the role on ${source})` : ""}.`,
    s(o.why),
    list &&
      (formal ? `In my work so far I have built strong skills in ${list}.` : `I bring hands-on experience in ${list}.`),
    s(o.proof),
    formal
      ? `I would welcome the chance to discuss how I can contribute to ${company}. Thank you for your time and consideration.`
      : `I'd be glad to talk about how I could help ${company}. Thanks for reading!`,
  ].filter(Boolean);
  return {
    head: [
      name,
      ...s(o.contact, 300)
        .split("\n")
        .map((x) => x.trim())
        .filter(Boolean),
    ],
    date: s(o.date, 40),
    to: [to, company].filter(Boolean),
    subject: `Application for ${role}`,
    greet,
    paras,
    close: s(o.closing, 40) || (formal ? "Yours sincerely," : "Best regards,"),
    name,
  };
}

const def: ToolDef<null, string, Opt> = {
  id: "cover-letter-builder",
  name: "Cover Letter Builder",
  category: "Text & writing",
  template: "generator",
  keywords: [
    "cover letter",
    "job application letter",
    "cover letter template",
    "application letter",
    "covering letter",
  ],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Build a one-page cover letter from the role, the company, why you want it, your key skills and one proof of what you've done. Pick a formal or friendly tone, then copy the text or save a clean A4 PDF.",
  options: {
    defaults: {
      name: "Asha Verma",
      contact: "Pune · +91 98765 43210\nasha.verma@example.com",
      date: "14 December 2026",
      to: "",
      company: "Northwind Studio",
      role: "Product Designer",
      source: "LinkedIn",
      why: "Your work on accessible banking apps is exactly the kind of design I care about: clear, calm screens that anyone can use.",
      skills: "user research\nprototyping in Figma\ndesign systems",
      proof: "At my last job I redesigned our checkout flow, cutting drop-offs by 18% in three months.",
      tone: "formal",
      closing: "",
    },
    fields: [
      { key: "name", label: "Your name", type: "text" },
      { key: "contact", label: "Your contacts (one per line)", type: "text", multiline: true },
      { key: "date", label: "Date", type: "text" },
      { key: "role", label: "Role", type: "text" },
      { key: "company", label: "Company", type: "text" },
      { key: "to", label: "Hiring manager's name (optional)", type: "text" },
      { key: "source", label: "Where you saw the job (optional)", type: "text" },
      { key: "why", label: "Why this company and role", type: "text", multiline: true },
      { key: "skills", label: "Key skills, one per line (up to 5)", type: "text", multiline: true },
      { key: "proof", label: "One thing you achieved", type: "text", multiline: true },
      {
        key: "tone",
        label: "Tone",
        type: "segmented",
        choices: [
          ["formal", "Formal"],
          ["friendly", "Friendly"],
        ],
      },
      { key: "closing", label: "Sign-off (optional)", type: "text" },
    ],
  },
  async run(_, o) {
    const l = letter(o);
    return [
      ...l.head,
      "",
      l.date,
      "",
      ...l.to,
      "",
      `Subject: ${l.subject}`,
      "",
      l.greet,
      "",
      ...l.paras.flatMap((p) => [p, ""]),
      l.close,
      l.name,
    ]
      .join("\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  },
  pdf: (_, o): PdfDoc[] => {
    const l = letter(o);
    const t = (text: string, extra: Partial<Extract<PdfBlock, { type: "text" }>> = {}): PdfBlock => ({
      type: "text",
      text,
      size: 11,
      gap: 0,
      ...extra,
    });
    return [
      {
        name: safeName(`Cover letter ${l.name}`),
        page: "a4",
        marginMm: 22,
        title: `Cover letter: ${l.subject}`,
        blocks: [
          t(l.head[0]!, { size: 18, bold: true, gap: 2 }),
          t(l.head.slice(1).join("\n"), { size: 9.5, color: "#5d5869", gap: 4 }),
          { type: "rule", color: "#d6d2dc" },
          { type: "space", mm: 4 },
          t(l.date, { gap: 10 }),
          t(l.to.join("\n"), { gap: 10 }),
          t(l.subject, { bold: true, gap: 10 }),
          t(l.greet, { gap: 8 }),
          ...l.paras.map((p) => t(p, { gap: 8 })),
          t(l.close, { gap: 14 }),
          t(l.name, { bold: true }),
        ],
      },
    ];
  },
  examples: [
    {
      name: "formal",
      input: null,
      expect: (r) =>
        r.startsWith("Asha Verma") &&
        r.includes("Dear Hiring Manager,") &&
        r.includes("user research, prototyping in Figma and design systems") &&
        r.endsWith("Yours sincerely,\nAsha Verma"),
    },
    {
      name: "edge: friendly to a named person",
      input: null,
      opts: { tone: "friendly", to: "Ms Rao", role: "Engineer" },
      expect: (r) => r.includes("Dear Ms Rao,") && r.includes("as an Engineer"),
    },
    { name: "invalid: no role", input: null, opts: { role: "" }, error: "role and the company" },
  ],
};
export default def;
