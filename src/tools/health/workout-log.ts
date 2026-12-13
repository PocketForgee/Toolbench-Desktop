import { fmtSig } from "../../core/format";
import { within } from "../../studios/kit/log";
import { logTool, n, s, total } from "../_lib/log";

const def = logTool({
  id: "workout-log",
  name: "Workout Log",
  category: "Health",
  keywords: ["workout log", "gym log", "exercise diary", "training log", "sets and reps", "lifting tracker"],
  about:
    "Log each exercise with sets, reps, weight or minutes. See this week's workout days, time and volume, and your heaviest lift for each exercise.",
  log: {
    noun: "exercise",
    fields: [
      { key: "ex", label: "Exercise", type: "text", required: true, placeholder: "Squat, Running…" },
      { key: "sets", label: "Sets", type: "number", min: 1, max: 100 },
      { key: "reps", label: "Reps per set", type: "number", min: 1, max: 1000 },
      { key: "kg", label: "Weight", type: "number", unit: "kg", min: 0, max: 1000 },
      { key: "min", label: "Minutes", type: "number", min: 0, max: 1440 },
      { key: "note", label: "Note", type: "text" },
    ],
    line: (r) =>
      [
        s(r, "ex"),
        n(r, "sets") && n(r, "reps") ? `${n(r, "sets")} × ${n(r, "reps")}` : "",
        n(r, "kg") ? `${n(r, "kg")} kg` : "",
        n(r, "min") ? `${n(r, "min")} min` : "",
      ]
        .filter(Boolean)
        .join(" · "),
    summary(recs, now) {
      const week = within(recs, now, 7);
      const days = new Set(week.map((r) => new Date(r.at).toDateString())).size;
      const vol = week.reduce((a, r) => a + n(r, "sets") * n(r, "reps") * n(r, "kg"), 0);
      const best = new Map<string, number>();
      for (const r of recs) {
        const k = s(r, "ex").trim().toLowerCase();
        if (k && n(r, "kg") > (best.get(k) ?? 0)) best.set(k, n(r, "kg"));
      }
      const top = [...best].sort((a, b) => b[1] - a[1]).slice(0, 3);
      return [
        ["Workout days, 7 days", String(days)],
        ["Minutes, 7 days", fmtSig(total(week, "min"), 6)],
        ["Volume, 7 days", `${fmtSig(vol, 6)} kg`],
        ...top.map(([k, v]): [string, string] => [`Heaviest ${k}`, `${v} kg`]),
      ];
    },
  },
});
export default def;
