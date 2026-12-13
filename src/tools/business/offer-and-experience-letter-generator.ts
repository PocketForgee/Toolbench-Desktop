import { ToolError } from "../../core/types";
import { linesOf } from "../_lib/doc";
import { docTool } from "../_lib/docpdf";

type Opt = {
  kind: string;
  company: string;
  person: string;
  pronoun: string;
  role: string;
  start: string;
  end: string;
  pay: string;
  place: string;
  conduct: string;
  extra: string;
  signer: string;
  signerTitle: string;
  date: string;
};

const PRON: Record<string, [string, string]> = { they: ["They", "their"], she: ["She", "her"], he: ["He", "his"] };

export default docTool<Opt>({
  id: "offer-and-experience-letter-generator",
  name: "Offer & Experience Letter Generator",
  keywords: ["offer letter", "experience letter", "job offer letter format", "relieving letter", "employment letter"],
  about:
    "An offer letter (role, start date, pay, place of work) or an experience letter (role and dates served, with a line on their work), on your company's header with a signature block. Save it as a PDF or PNG.",
  options: {
    defaults: {
      kind: "offer",
      company: "Nova Labs Pvt Ltd\n3rd Floor, Tech Park, Hyderabad 500081",
      person: "Priya Nair",
      pronoun: "they",
      role: "Product Designer",
      start: "5 January 2027",
      end: "",
      pay: "₹14,00,000 a year (CTC), paid monthly",
      place: "Hyderabad office, five days a week",
      conduct: "sincere, skilled and a pleasure to work with",
      extra: "This offer depends on the usual background check. Please sign and return a copy by 20 December 2026.",
      signer: "Arvind Rao",
      signerTitle: "Head of People",
      date: "12 December 2026",
    },
    fields: [
      {
        key: "kind",
        label: "Letter",
        type: "segmented",
        choices: [
          ["offer", "Offer"],
          ["experience", "Experience"],
        ],
      },
      { key: "company", label: "Company: name, then address lines", type: "text", multiline: true },
      { key: "person", label: "Employee's name", type: "text" },
      {
        key: "pronoun",
        label: "Refer to them as",
        type: "segmented",
        choices: [
          ["they", "They"],
          ["she", "She"],
          ["he", "He"],
        ],
        when: (o) => o.kind === "experience",
      },
      { key: "role", label: "Role", type: "text" },
      { key: "start", label: "Start date", type: "text" },
      { key: "end", label: "Last working day", type: "text", when: (o) => o.kind === "experience" },
      { key: "pay", label: "Pay", type: "text", when: (o) => o.kind === "offer" },
      { key: "place", label: "Place of work", type: "text", when: (o) => o.kind === "offer" },
      { key: "conduct", label: "Their work was…", type: "text", when: (o) => o.kind === "experience" },
      { key: "extra", label: "Other terms or lines", type: "text", multiline: true },
      { key: "signer", label: "Signed by", type: "text" },
      { key: "signerTitle", label: "Their title", type: "text" },
      { key: "date", label: "Date", type: "text" },
    ],
  },
  file: (o) => `${o.kind === "experience" ? "Experience" : "Offer"} letter ${o.person}`,
  spec(o) {
    const person = String(o.person ?? "").trim();
    const role = String(o.role ?? "").trim();
    if (!person || !role) throw new ToolError("Add the person's name and role.");
    const company = linesOf(o.company);
    const firm = company[0] ?? "the company";
    const exp = o.kind === "experience";
    if (exp && !String(o.end ?? "").trim()) throw new ToolError("Add the last working day.");
    const [They, their] = Object.hasOwn(PRON, String(o.pronoun)) ? PRON[String(o.pronoun)]! : PRON.they!;
    const verb = They === "They" ? "were" : "was";
    const body = exp
      ? [
          "To whom it may concern,",
          `This is to certify that ${person} worked with ${firm} as ${role} from ${o.start} to ${o.end}.`,
          ...(String(o.conduct ?? "").trim()
            ? [
                `During this time ${They.toLowerCase()} ${verb} ${String(o.conduct).trim()}. We wish ${their === "their" ? "them" : their === "her" ? "her" : "him"} the very best.`,
              ]
            : []),
        ]
      : [
          `Dear ${person},`,
          `We are pleased to offer you the role of ${role} at ${firm}, starting on ${o.start}.`,
          ...(String(o.pay ?? "").trim() ? [`Your pay will be ${String(o.pay).trim()}.`] : []),
          ...(String(o.place ?? "").trim() ? [`You will work from ${String(o.place).trim()}.`] : []),
        ];
    for (const l of linesOf(o.extra, 6)) body.push(l);
    body.push(exp ? "" : "We look forward to working with you.");
    return {
      title: exp ? "Experience letter" : "Offer letter",
      sub: [`Date: ${o.date}`],
      from: company,
      blocks: exp ? [] : [{ label: "To", lines: [person] }],
      body: body.filter(Boolean),
      head: [],
      widths: [],
      right: [],
      rows: [],
      totals: [],
      signature: [`${o.signer}, ${o.signerTitle}`, ...(exp ? [] : [`Accepted: ${person}`])],
    };
  },
  examples: [
    {
      name: "offer letter",
      input: null,
      expect: (s) => s.includes("Offer letter") && s.includes("Product Designer") && s.includes("₹14,00,000"),
    },
    {
      name: "experience letter",
      input: null,
      opts: { kind: "experience", end: "30 November 2026", pronoun: "she" },
      expect: (s) => s.includes("Experience letter") && s.includes("30 November 2026") && s.includes("she was sincere"),
    },
    { name: "edge: escapes names", input: null, opts: { person: "A <B>" }, expect: (s) => s.includes("A &lt;B&gt;") },
    {
      name: "invalid: experience without an end",
      input: null,
      opts: { kind: "experience", end: "" },
      error: "last working day",
    },
  ],
});
