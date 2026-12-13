import type { LogRecord } from "../../core/types";
import { label, logTool, s } from "../_lib/log";

const PLATFORMS: [string, string][] = [
  ["instagram", "Instagram"],
  ["youtube", "YouTube"],
  ["x", "X"],
  ["linkedin", "LinkedIn"],
  ["facebook", "Facebook"],
  ["tiktok", "TikTok"],
  ["blog", "Blog"],
  ["newsletter", "Newsletter"],
  ["other", "Other"],
];
const STATUS: [string, string][] = [
  ["idea", "Idea"],
  ["draft", "Drafting"],
  ["ready", "Ready"],
  ["scheduled", "Scheduled"],
  ["posted", "Posted"],
];

export function plan(recs: LogRecord[], now: number) {
  const open = recs.filter((r) => s(r, "status") !== "posted");
  return {
    week: open.filter((r) => r.at >= now && r.at < now + 7 * 86400000).length,
    late: open.filter((r) => r.at < now).length,
    posted: recs.length - open.length,
  };
}

const def = logTool({
  id: "content-calendar-planner",
  name: "Content Calendar Planner",
  category: "Social",
  keywords: [
    "content calendar",
    "social media planner",
    "post schedule",
    "editorial calendar",
    "content plan",
    "posting plan",
  ],
  about:
    "Plan posts by date, platform and status, from idea to posted. See what's due this week and what's overdue. Export CSV to share with a team.",
  log: {
    noun: "post",
    fields: [
      { key: "title", label: "Post", type: "text", required: true, placeholder: "Behind the scenes reel" },
      { key: "platform", label: "Platform", type: "select", choices: PLATFORMS },
      { key: "status", label: "Status", type: "select", required: true, choices: STATUS },
      { key: "note", label: "Caption or notes", type: "text" },
    ],
    line: (r) => `${s(r, "title")} · ${label(PLATFORMS, s(r, "platform"))} · ${label(STATUS, s(r, "status"))}`,
    summary(recs, now) {
      const p = plan(recs, now);
      return [
        ["Due in the next 7 days", String(p.week)],
        ["Overdue", String(p.late)],
        ["Posted", String(p.posted)],
        ...STATUS.slice(0, 4).map(([k, l]): [string, string] => [
          l,
          String(recs.filter((r) => s(r, "status") === k).length),
        ]),
      ];
    },
  },
});
export default def;
