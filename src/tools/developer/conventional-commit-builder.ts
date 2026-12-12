import { ToolError, type ToolDef } from "../../core/types";

type Opt = {
  type: string;
  scope: string;
  subject: string;
  body: string;
  breaking: boolean;
  note: string;
  issues: string;
};

const TYPES: [string, string][] = [
  ["feat", "feat: a new feature"],
  ["fix", "fix: a bug fix"],
  ["docs", "docs: documentation only"],
  ["style", "style: formatting, no code change"],
  ["refactor", "refactor: neither fix nor feature"],
  ["perf", "perf: faster"],
  ["test", "test: tests only"],
  ["build", "build: build system or dependencies"],
  ["ci", "ci: CI configuration"],
  ["chore", "chore: other upkeep"],
  ["revert", "revert: undo an earlier commit"],
];

/** Greedy wrap at 72 columns. Blank lines and list items keep their own lines. */
function wrap(text: string): string {
  return text
    .trim()
    .split(/\r?\n/)
    .map((line) => {
      const lead = /^\s*([-*]|\d+\.)\s+/.exec(line)?.[0] ?? "";
      const out: string[] = [];
      let cur = lead;
      for (const w of line.slice(lead.length).split(/\s+/).filter(Boolean)) {
        if (cur.trim() && cur.length + w.length > 72) {
          out.push(cur.trimEnd());
          cur = " ".repeat(lead.length);
        }
        cur += w + " ";
      }
      out.push(cur.trimEnd());
      return out.join("\n");
    })
    .join("\n");
}

const def: ToolDef<null, string, Opt> = {
  id: "conventional-commit-builder",
  name: "Conventional Commit Builder",
  category: "Developer",
  template: "generator",
  keywords: ["conventional commits", "commit message", "git commit", "semantic commit", "commitlint", "changelog"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Writes a commit message in the Conventional Commits format (feat(scope): subject), with the body wrapped at 72 columns, a BREAKING CHANGE footer and Closes #issue lines.",
  options: {
    defaults: {
      type: "feat",
      scope: "auth",
      subject: "add password reset by email",
      body: "",
      breaking: false,
      note: "",
      issues: "",
    },
    fields: [
      { key: "type", label: "Type", type: "select", choices: TYPES },
      { key: "scope", label: "Scope (optional)", type: "text", placeholder: "api, ui, auth" },
      { key: "subject", label: "Subject", type: "text", placeholder: "what the change does, in the imperative" },
      { key: "body", label: "Body (optional)", type: "text", multiline: true, placeholder: "Why the change, and how" },
      { key: "breaking", label: "Breaking change", type: "toggle", hint: "Adds ! and a BREAKING CHANGE footer" },
      { key: "note", label: "What breaks", type: "text", when: (o) => o.breaking === true },
      { key: "issues", label: "Closes issues (optional)", type: "text", placeholder: "12, 34 or PROJ-7" },
    ],
  },
  async run(_, o) {
    const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
    const type = TYPES.some(([t]) => t === o.type) ? o.type : "feat";
    const scope = str(o.scope).toLowerCase().replace(/\s+/g, "-").replace(/[()]/g, "");
    // Lower-case the first letter unless it starts an acronym (API, CSS).
    const subject = str(o.subject)
      .replace(/\s+/g, " ")
      .replace(/\.+$/, "")
      .replace(/^[A-Z](?![A-Z])/, (c) => c.toLowerCase());
    if (!subject) throw new ToolError("Write a subject: what the commit does, like “add login page”.");
    const header = `${type}${scope ? `(${scope})` : ""}${o.breaking === true ? "!" : ""}: ${subject}`;
    if (header.length > 100)
      throw new ToolError(
        `The first line is ${header.length} characters; commitlint allows 100. Move detail to the body.`,
      );
    const footers: string[] = [];
    if (o.breaking === true && str(o.note)) footers.push(`BREAKING CHANGE: ${str(o.note)}`);
    for (const ref of str(o.issues)
      .split(/[\s,;]+/)
      .filter(Boolean))
      footers.push(`Closes ${/^#?\d+$/.test(ref) ? `#${ref.replace("#", "")}` : ref}`);
    return [header, str(o.body) && wrap(str(o.body)), footers.join("\n")].filter(Boolean).join("\n\n");
  },
  examples: [
    { name: "a feature with a scope", input: null, expect: "feat(auth): add password reset by email" },
    {
      name: "edge: breaking, wrapped body, issues, tidy subject",
      input: null,
      opts: {
        type: "refactor",
        scope: "Api Client",
        subject: "Drop the v1 endpoints.",
        body: "The v1 endpoints were deprecated a year ago and nothing in the app calls them any more, so they go now.\n- update SDKs",
        breaking: true,
        note: "v1 URLs return 404",
        issues: "12, #34 PROJ-7",
      },
      expect:
        "refactor(api-client)!: drop the v1 endpoints\n\nThe v1 endpoints were deprecated a year ago and nothing in the app calls\nthem any more, so they go now.\n- update SDKs\n\nBREAKING CHANGE: v1 URLs return 404\nCloses #12\nCloses #34\nCloses PROJ-7",
    },
    {
      name: "edge: acronym keeps its case",
      input: null,
      opts: { type: "docs", scope: "", subject: "API keys section" },
      expect: "docs: API keys section",
    },
    { name: "invalid: no subject", input: null, opts: { subject: " " }, error: "Write a subject" },
  ],
};
export default def;
