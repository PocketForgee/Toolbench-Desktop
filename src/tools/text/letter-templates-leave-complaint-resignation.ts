import { ToolError, type ToolDef } from "../../core/types";

type Kind = "leave" | "sick" | "wfh" | "resignation" | "complaint" | "refund";
type Opt = { kind: Kind; name: string; to: string; org: string; dates: string; details: string; date: string };

const str = (v: unknown, fill: string) => (typeof v === "string" && v.trim() ? v.trim() : fill);

const BODIES: Record<Kind, (o: Record<keyof Opt, string>) => [subject: string, body: string]> = {
  leave: (o) => [
    `Leave request for ${o.dates}`,
    `I would like to request leave from work for ${o.dates}.\n\n${o.details}\n\nI will finish my urgent work before I go and hand over anything that can't wait. I can be reached by phone for emergencies.\n\nPlease let me know if these dates work for the team.`,
  ],
  sick: (o) => [
    `Sick leave for ${o.dates}`,
    `I am unwell and won't be able to come to work for ${o.dates}.\n\n${o.details}\n\nI will share a medical certificate if it is needed and will keep you posted if I need more time. Please contact me by email for anything urgent.`,
  ],
  wfh: (o) => [
    `Request to work from home on ${o.dates}`,
    `I would like to work from home on ${o.dates}.\n\n${o.details}\n\nI will be online during my usual hours, available on chat and phone, and will join every scheduled meeting.`,
  ],
  resignation: (o) => [
    `Resignation, ${o.name}`,
    `Please accept this letter as notice of my resignation from ${o.org}. My last working day will be ${o.dates}.\n\n${o.details}\n\nI am grateful for the opportunities I have had here. I will do everything I can to hand over my work smoothly before I leave.`,
  ],
  complaint: (o) => [
    `Complaint: ${o.details.split("\n")[0]!.slice(0, 60)}`,
    `I am writing to complain about a problem I had with ${o.org} on ${o.dates}.\n\n${o.details}\n\nI would like this put right within 14 days. Please reply to confirm you have received this letter and tell me what you will do about it.`,
  ],
  refund: (o) => [
    `Refund request for my purchase on ${o.dates}`,
    `On ${o.dates} I bought from ${o.org}, and I am asking for a full refund.\n\n${o.details}\n\nPlease refund the full amount to my original payment method within 14 days. I have kept my receipt and can return the item if needed.`,
  ],
};

const def: ToolDef<null, string, Opt> = {
  id: "letter-templates-leave-complaint-resignation",
  name: "Letter Templates (leave/complaint/resignation)",
  category: "Text & writing",
  template: "generator",
  keywords: [
    "leave application",
    "resignation letter",
    "complaint letter",
    "sick leave email",
    "refund request letter",
    "letter format",
  ],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Ready-to-send letters for leave, sick leave, working from home, resignation, a complaint or a refund. Fill in the blanks; anything left empty stays as a [placeholder] to complete.",
  options: {
    defaults: { kind: "leave", name: "", to: "", org: "", dates: "", details: "", date: "" },
    fields: [
      {
        key: "kind",
        label: "Letter",
        type: "select",
        choices: [
          ["leave", "Leave request"],
          ["sick", "Sick leave"],
          ["wfh", "Work from home"],
          ["resignation", "Resignation"],
          ["complaint", "Complaint"],
          ["refund", "Refund request"],
        ],
      },
      { key: "name", label: "Your name", type: "text", placeholder: "Asha Rao" },
      { key: "to", label: "To", type: "text", placeholder: "Mr Mehta, HR Manager" },
      { key: "org", label: "Company or shop", type: "text", placeholder: "Brightline Pvt Ltd" },
      { key: "dates", label: "Dates", type: "text", placeholder: "15 to 19 January 2027" },
      { key: "details", label: "Reason and details", type: "text", multiline: true },
      { key: "date", label: "Letter date (empty for today)", type: "text", placeholder: "12 December 2026" },
    ],
  },
  async run(_, o) {
    const kind: Kind = Object.hasOwn(BODIES, String(o.kind)) ? o.kind : "leave";
    const f = {
      kind,
      name: str(o.name, "[your name]"),
      to: str(o.to, "[recipient name and title]"),
      org: str(o.org, "[company name]"),
      dates: str(o.dates, "[dates]"),
      details: str(o.details, "[reason, in one or two sentences]"),
      date: str(o.date, new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })),
    };
    if (f.details.length > 5000) throw new ToolError("Keep the details under 5,000 characters.");
    const [subject, body] = BODIES[kind](f);
    return `${f.date}\n\nTo: ${f.to}\n${f.org}\n\nSubject: ${subject}\n\nDear ${f.to.split(",")[0]},\n\n${body}\n\nYours sincerely,\n${f.name}`;
  },
  examples: [
    {
      name: "a filled leave request",
      input: null,
      opts: {
        name: "Asha Rao",
        to: "Mr Mehta, HR Manager",
        org: "Brightline",
        dates: "15 to 19 January 2027",
        details: "My sister is getting married.",
        date: "12 December 2026",
      },
      expect: (s) =>
        s.startsWith(
          "12 December 2026\n\nTo: Mr Mehta, HR Manager\nBrightline\n\nSubject: Leave request for 15 to 19 January 2027\n\nDear Mr Mehta,",
        ) &&
        s.includes("My sister is getting married.") &&
        s.endsWith("Yours sincerely,\nAsha Rao"),
    },
    {
      name: "edge: empty fields stay as placeholders",
      input: null,
      opts: { kind: "resignation", date: "1 March 2027" },
      expect: (s) =>
        s.includes("resignation from [company name]") &&
        s.includes("My last working day will be [dates]") &&
        s.endsWith("[your name]"),
    },
    {
      name: "edge: complaint subject from the first line",
      input: null,
      opts: { kind: "complaint", details: "Broken blender delivered\nThe jar was cracked.", date: "x" },
      expect: (s) => s.includes("Subject: Complaint: Broken blender delivered"),
    },
  ],
};
export default def;
