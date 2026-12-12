import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";
import { est, num } from "../_lib/health";

type Opt = { doses: string; at: string; half: number };

const mins = (s: string) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(s.trim());
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return null;
  return Number(m[1]) * 60 + Number(m[2]);
};
const hm = (m: number) =>
  `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(Math.round(m) % 60).padStart(2, "0")}`;

// Caffeine leaves the body by first-order kinetics: left = dose × 0.5^(hours / half-life). Half-life about 5 hours in
// healthy adults (range ~1.5–9.5; longer in pregnancy and with some medicines; FDA). Cross-checks: 200 mg at 08:00 →
// 50 mg at 18:00 (two half-lives); two coffees add; the level is down to 50 mg at 18:00 for that single dose.
const def = calc<Opt>({
  id: "caffeine-half-life-calculator",
  name: "Caffeine Half-life Calculator",
  category: "Health",
  keywords: [
    "caffeine half life",
    "caffeine in body",
    "coffee before bed",
    "caffeine calculator",
    "sleep and caffeine",
    "mg of caffeine",
  ],
  about:
    "How much caffeine is still in your body at bedtime from today's coffee, tea and energy drinks, and when it falls to 50 mg.",
  options: {
    defaults: { doses: "08:00, 200", at: "18:00", half: 5 },
    fields: [
      {
        key: "doses",
        label: "One a line: time, mg (coffee ~95, espresso ~63, tea ~47, cola ~34)",
        type: "text",
        multiline: true,
      },
      { key: "at", label: "Check at", type: "time" },
      { key: "half", label: "Half-life", type: "number", min: 1, max: 12, step: 0.5, unit: "hours" },
    ],
  },
  async run(_, o) {
    const h = num(o.half, "Half-life", 1, 12) * 60;
    const at = mins(String(o.at ?? ""));
    if (at === null) throw new ToolError("Enter the time to check like 22:00.");
    const lines = String(o.doses ?? "")
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    if (!lines.length) throw new ToolError("Enter one drink a line: time, mg.");
    if (lines.length > 50) throw new ToolError("Up to 50 drinks.");
    const doses = lines.map((l) => {
      const [t, mg] = l.split(/[,\t]/).map((x) => x.trim());
      const tm = mins(t ?? "");
      const v = Number(mg);
      if (tm === null || !Number.isFinite(v) || v < 0 || v > 2000)
        throw new ToolError(`"${l.slice(0, 30)}": write time, mg like 08:00, 95.`);
      return { t: tm, mg: v };
    });
    const level = (m: number) => doses.filter((d) => d.t <= m).reduce((s, d) => s + d.mg * 0.5 ** ((m - d.t) / h), 0);
    const last = Math.max(...doses.map((d) => d.t));
    let under = last;
    while (level(under) > 50 && under < last + 48 * 60) under++;
    const total = doses.reduce((s, d) => s + d.mg, 0);
    return {
      primary: { label: `mg left at ${hm(at)}`, value: String(Math.round(level(at))) },
      rows: [
        ["50 mg or less from", under - last >= 24 * 60 ? "after midnight +1" : hm(under)],
        ["Had today", `${total} mg${total > 400 ? " (over the 400 mg daily guide)" : ""}`],
      ],
      note: est(
        "Half-life decay: dose × 0.5^(hours ÷ half-life); the FDA guide for healthy adults is up to 400 mg a day",
      ),
    };
  },
  examples: [
    {
      name: "200 mg at 08:00, at 18:00",
      input: null,
      expect: (o) => o.primary.value === "50" && row(o, "50 mg or less from") === "18:00",
    },
    {
      name: "two coffees add up",
      input: null,
      opts: { doses: "08:00, 95\n13:00, 95", at: "13:00" },
      expect: (o) => o.primary.value === "143",
    },
    {
      name: "edge: drinks after the check don't count",
      input: null,
      opts: { doses: "20:00, 100", at: "18:00" },
      expect: (o) => o.primary.value === "0",
    },
    { name: "invalid: bad line", input: null, opts: { doses: "coffee" }, error: "time, mg" },
  ],
});
export default def;
