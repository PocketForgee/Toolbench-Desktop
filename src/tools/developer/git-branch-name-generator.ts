import type { ToolDef } from "../../core/types";
import { int } from "../_lib/random";
import { slugify } from "./slug-generator";

type Opt = { type: string; ticket: string; title: string; sep: "/" | "-"; max: number };

const TYPES = ["feature", "fix", "hotfix", "chore", "docs", "refactor", "test", "release"];

const def: ToolDef<null, string, Opt> = {
  id: "git-branch-name-generator",
  name: "Git Branch Name Generator",
  category: "Developer",
  template: "generator",
  keywords: ["branch name", "git branch", "feature branch", "branch naming convention", "jira branch"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "A tidy branch name from a ticket and a title: feature/PROJ-142-add-dark-mode. Only characters git and every host accept.",
  options: {
    defaults: { type: "feature", ticket: "PROJ-142", title: "Add dark mode to the settings page", sep: "/", max: 60 },
    fields: [
      { key: "type", label: "Kind", type: "chips", choices: TYPES.map((t) => [t, t] as [string, string]) },
      { key: "ticket", label: "Ticket (optional)", type: "text", placeholder: "PROJ-142" },
      { key: "title", label: "What it does", type: "text" },
      {
        key: "sep",
        label: "After the kind",
        type: "segmented",
        choices: [
          ["/", "feature/…"],
          ["-", "feature-…"],
        ],
      },
      { key: "max", label: "Longest", type: "slider", min: 20, max: 100, ends: ["20", "100"] },
    ],
  },
  async run(_, o) {
    const type = TYPES.includes(o.type) ? o.type : "feature";
    const ticket = typeof o.ticket === "string" ? slugify(o.ticket, "-", false).toUpperCase() : "";
    const title = typeof o.title === "string" ? slugify(o.title.replace(/\b(the|a|an)\b/gi, " ")) : "";
    const head = `${type}${o.sep === "-" ? "-" : "/"}${ticket ? ticket + (title ? "-" : "") : ""}`;
    const room = int(o.max, 20, 100, 60) - head.length;
    const tail =
      room > 0 && title.length > room ? title.slice(0, room).replace(/-[^-]*$/, "") || title.slice(0, room) : title;
    return (head + tail).replace(/-+$/, "") || type;
  },
  examples: [
    { name: "ticket and title", input: null, expect: "feature/PROJ-142-add-dark-mode-to-settings-page" },
    {
      name: "edge: long title cut at a word",
      input: null,
      opts: {
        type: "fix",
        ticket: "",
        title: "Crash when the user uploads a very large photo from the gallery",
        max: 30,
      },
      expect: "fix/crash-when-user-uploads",
    },
    {
      name: "edge: accents and symbols",
      input: null,
      opts: { ticket: "ab 7", title: "Ünïcode & émoji 🎉 support", sep: "-" },
      expect: "feature-AB-7-unicode-and-emoji-support",
    },
  ],
};
export default def;
