import { calc, num, row } from "../_lib/calc";

type Opt = {
  mah: number;
  mode: string;
  ma: number;
  on: number;
  sleep: number;
  onSec: number;
  period: number;
  derate: number;
};

const span = (h: number) =>
  h >= 48 ? `${(h / 24).toFixed(1)} days` : h >= 1 ? `${h.toFixed(1)} hours` : `${(h * 60).toFixed(0)} minutes`;

// Hours = capacity (mAh) × usable share ÷ average current (mA). Duty cycle: average = (active × on time + sleep × off
// time) ÷ period. Cross-checks: 2,000 mAh at 100 mA → 20 h, 17 h at 85%; 10 mA for 1 s and 0.01 mA for 59 s →
// 0.1765 mA average → 472 days at 100%.
const def = calc<Opt>({
  id: "battery-life-calculator",
  name: "Battery Life Calculator",
  category: "Home & DIY",
  keywords: ["battery life", "mah calculator", "how long will battery last", "runtime", "duty cycle", "power bank"],
  about:
    "How long a battery lasts from its mAh and the current drawn, including devices that wake up and sleep (duty cycle).",
  options: {
    defaults: { mah: 2000, mode: "steady", ma: 100, on: 10, sleep: 0.01, onSec: 1, period: 60, derate: 85 },
    fields: [
      { key: "mah", label: "Capacity", type: "number", min: 1, max: 1e7, unit: "mAh" },
      {
        key: "mode",
        label: "Load",
        type: "segmented",
        choices: [
          ["steady", "Steady"],
          ["duty", "Wakes and sleeps"],
        ],
      },
      {
        key: "ma",
        label: "Current",
        type: "number",
        min: 0.001,
        max: 1e6,
        step: 0.001,
        unit: "mA",
        when: (o) => o.mode !== "duty",
      },
      {
        key: "on",
        label: "Awake current",
        type: "number",
        min: 0.001,
        max: 1e6,
        step: 0.001,
        unit: "mA",
        when: (o) => o.mode === "duty",
      },
      {
        key: "onSec",
        label: "Awake for",
        type: "number",
        min: 0.001,
        max: 86400,
        step: 0.001,
        unit: "s",
        when: (o) => o.mode === "duty",
      },
      {
        key: "sleep",
        label: "Sleep current",
        type: "number",
        min: 0,
        max: 1e6,
        step: 0.001,
        unit: "mA",
        when: (o) => o.mode === "duty",
      },
      {
        key: "period",
        label: "Every",
        type: "number",
        min: 0.001,
        max: 86400,
        step: 0.001,
        unit: "s",
        when: (o) => o.mode === "duty",
      },
      { key: "derate", label: "Usable capacity", type: "number", min: 1, max: 100, unit: "%" },
    ],
  },
  async run(_, o) {
    let avg: number;
    if (o.mode === "duty") {
      const period = num(o.period, "Period", 0.001, 86400);
      const onS = Math.min(num(o.onSec, "Awake time", 0.001, 86400), period);
      avg =
        (num(o.on, "Awake current", 0.001, 1e6) * onS + num(o.sleep, "Sleep current", 0, 1e6) * (period - onS)) /
        period;
    } else avg = num(o.ma, "Current", 0.001, 1e6);
    const h = (num(o.mah, "Capacity", 1, 1e7) * num(o.derate, "Usable capacity", 1, 100)) / 100 / avg;
    return {
      primary: { label: "battery life", value: span(h) },
      rows: [
        ["Hours", h.toFixed(1)],
        ["Average current", `${+avg.toPrecision(4)} mA`],
      ],
      note: "Cold, age and high current pulses cut real capacity; 70–85% usable is typical.",
    };
  },
  examples: [
    { name: "2,000 mAh at 100 mA, 85%", input: null, expect: (o) => o.primary.value === "17.0 hours" },
    { name: "100% usable", input: null, opts: { derate: 100 }, expect: (o) => row(o, "Hours") === "20.0" },
    {
      name: "edge: a sensor waking 1 s a minute",
      input: null,
      opts: { mode: "duty", derate: 100 },
      expect: (o) => row(o, "Average current") === "0.1765 mA" && o.primary.value === "472.1 days",
    },
    { name: "invalid: 0 mA", input: null, opts: { ma: 0 }, error: "Current" },
  ],
});
export default def;
