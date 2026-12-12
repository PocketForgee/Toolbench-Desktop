import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";
import { BODY_DEFAULTS, est, kgOf, num, UNIT_FIELD, WEIGHT_FIELDS, type Body } from "../_lib/health";

type Opt = Body & { act: string; met: number; mins: number };

/** Compendium of Physical Activities (Ainsworth et al., 2011): MET values. */
export const MET: Record<string, [string, number]> = {
  walk25: ["Walking, 2.5 mph (4 km/h)", 3.0],
  walk30: ["Walking, 3 mph (4.8 km/h)", 3.5],
  walk35: ["Walking, 3.5 mph (5.6 km/h)", 4.3],
  walk40: ["Walking, 4 mph (6.4 km/h)", 5.0],
  hike: ["Hiking, cross-country", 6.0],
  run5: ["Running, 5 mph (8 km/h)", 8.3],
  run6: ["Running, 6 mph (9.7 km/h)", 9.8],
  run7: ["Running, 7 mph (11.3 km/h)", 11.0],
  run8: ["Running, 8 mph (12.9 km/h)", 11.8],
  run10: ["Running, 10 mph (16.1 km/h)", 14.5],
  bike10: ["Cycling, 10–11.9 mph, leisure", 6.8],
  bike12: ["Cycling, 12–13.9 mph, moderate", 8.0],
  bike14: ["Cycling, 14–15.9 mph, vigorous", 10.0],
  swimMod: ["Swimming laps, freestyle, light/moderate", 5.8],
  swimHard: ["Swimming laps, freestyle, vigorous", 9.8],
  yoga: ["Yoga, hatha", 2.5],
  weightsMod: ["Weight training, light/moderate", 3.5],
  weightsHard: ["Weight training, vigorous", 6.0],
  rope: ["Jumping rope, moderate", 11.8],
  aerobics: ["Aerobic dance, general", 7.3],
  elliptical: ["Elliptical trainer, moderate", 5.0],
  rowing: ["Rowing machine, moderate", 7.0],
  stairs: ["Stair climbing, fast", 8.8],
  basketball: ["Basketball, game", 8.0],
  football: ["Football (soccer), casual", 7.0],
  tennis: ["Tennis, singles", 8.0],
  badminton: ["Badminton, social", 5.5],
  cricket: ["Cricket, batting and bowling", 4.8],
  garden: ["Gardening, general", 3.8],
  clean: ["House cleaning, general", 3.3],
  custom: ["Other (enter the MET)", 0],
};

// kcal = MET × body weight (kg) × hours (1 MET ≈ 1 kcal per kg per hour). Cross-checks: 70 kg running at 6 mph
// (9.8 MET) for 30 minutes → 343 kcal; walking 3 mph for an hour at 80 kg → 280 kcal; custom MET 10 × 50 kg × 1 h →
// 500.
const def = calc<Opt>({
  id: "calories-burned-met",
  name: "Calories Burned (MET)",
  category: "Health",
  keywords: [
    "calories burned",
    "met",
    "exercise calories",
    "walking calories",
    "running calories",
    "activity calories",
  ],
  about:
    "Calories burned by an activity from its MET value, your weight and the time, for 30 common activities or any MET.",
  options: {
    defaults: { ...BODY_DEFAULTS, act: "run6", met: 5, mins: 30 },
    fields: [
      {
        key: "act",
        label: "Activity",
        type: "select",
        choices: Object.entries(MET).map(([k, [n, m]]) => [k, m ? `${n} · ${m} MET` : n]),
      },
      { key: "met", label: "MET", type: "number", min: 1, max: 25, step: 0.1, when: (o) => o.act === "custom" },
      { key: "mins", label: "For", type: "number", min: 1, max: 1440, step: 1, unit: "minutes" },
      UNIT_FIELD,
      ...WEIGHT_FIELDS,
    ],
  },
  async run(_, o) {
    if (!Object.hasOwn(MET, o.act)) throw new ToolError("Pick an activity.");
    const met = o.act === "custom" ? num(o.met, "MET", 1, 25) : MET[o.act]![1];
    const mins = num(o.mins, "Minutes", 1, 1440);
    const kcal = met * kgOf(o) * (mins / 60);
    return {
      primary: { label: "kcal burned", value: String(Math.round(kcal)) },
      rows: [
        ["Per minute", `${(kcal / mins).toFixed(1)} kcal`],
        ["MET", String(met)],
      ],
      note: est(
        "kcal = MET × kg × hours, MET values from the Compendium of Physical Activities (2011); fitness, terrain and effort change it",
      ),
    };
  },
  examples: [
    { name: "70 kg running 6 mph for 30 min", input: null, expect: (o) => o.primary.value === "343" },
    {
      name: "80 kg walking 3 mph for an hour",
      input: null,
      opts: { act: "walk30", kg: 80, mins: 60 },
      expect: (o) => o.primary.value === "280" && row(o, "MET") === "3.5",
    },
    {
      name: "edge: a custom MET",
      input: null,
      opts: { act: "custom", met: 10, kg: 50, mins: 60 },
      expect: (o) => o.primary.value === "500",
    },
    { name: "invalid: 0 minutes", input: null, opts: { mins: 0 }, error: "Minutes" },
  ],
});
export default def;
