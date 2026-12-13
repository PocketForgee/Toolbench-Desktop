import { fmtSig } from "../../core/format";
import { logTool, n } from "../_lib/log";

const def = logTool({
  id: "weight-log-with-chart",
  name: "Weight Log with Chart",
  category: "Health",
  keywords: ["weight log", "weight tracker", "weight chart", "weigh in", "weight loss tracker", "body weight diary"],
  about:
    "Log your weight and see it on a chart, with the change over the last 30 days, the lowest and the highest. Kept on this device only.",
  log: {
    noun: "weigh-in",
    fields: [
      { key: "kg", label: "Weight", type: "number", unit: "kg", min: 2, max: 400, required: true, placeholder: "70.5" },
      { key: "note", label: "Note", type: "text", placeholder: "After breakfast" },
    ],
    chart: { keys: ["kg"], unit: "kg" },
    summary(recs, now) {
      const s = [...recs].sort((a, b) => a.at - b.at).filter((r) => n(r, "kg") > 0);
      if (!s.length) return [];
      const last = s[s.length - 1]!;
      const ago = s.filter((r) => r.at <= now - 30 * 86400000).pop() ?? s[0]!;
      const ks = s.map((r) => n(r, "kg"));
      const ch = n(last, "kg") - n(ago, "kg");
      return [
        ["Latest", `${fmtSig(n(last, "kg"), 4)} kg`],
        [ago === s[0] ? "Change since the first" : "Change in 30 days", `${ch > 0 ? "+" : ""}${fmtSig(ch, 3)} kg`],
        ["Lowest", `${fmtSig(Math.min(...ks), 4)} kg`],
        ["Highest", `${fmtSig(Math.max(...ks), 4)} kg`],
      ];
    },
  },
});
export default def;
