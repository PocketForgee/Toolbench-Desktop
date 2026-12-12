// One rate from two counts (CTR, CPM, CPC, conversion rate), solving for whichever of the three is missing.
import { ToolError, type CalcResult, type ToolDef } from "../../core/types";
import { calc, num } from "./calc";

type Side = { key: string; label: string; money?: boolean };
type Spec = {
  id: string;
  name: string;
  keywords: string[];
  about: string;
  /** rate = top ÷ bottom × per. */
  top: Side;
  bottom: Side;
  rate: { label: string; per: number; unit: string };
  defaults: { top: number; bottom: number; rate: number };
  examples: ToolDef<null, CalcResult, RatioOpt>["examples"];
  extra?: (top: number, bottom: number, rate: number) => [string, string][];
};
export type RatioOpt = { find: string; top: number; bottom: number; rate: number };

const fmt = (v: number, money?: boolean) =>
  v.toLocaleString(
    "en-US",
    money ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : { maximumFractionDigits: 2 },
  );

export const ratioTool = (s: Spec) =>
  calc<RatioOpt>({
    id: s.id,
    name: s.name,
    category: "Business",
    keywords: s.keywords,
    about: s.about,
    options: {
      defaults: { find: "rate", ...s.defaults },
      fields: [
        {
          key: "find",
          label: "Find",
          type: "segmented",
          choices: [
            ["rate", s.rate.label],
            ["top", s.top.label],
            ["bottom", s.bottom.label],
          ],
        },
        { key: "top", label: s.top.label, type: "number", min: 0, max: 1e13, when: (o) => o.find !== "top" },
        { key: "bottom", label: s.bottom.label, type: "number", min: 0, max: 1e13, when: (o) => o.find !== "bottom" },
        {
          key: "rate",
          label: `${s.rate.label} (${s.rate.unit})`,
          type: "number",
          min: 0,
          max: 1e9,
          step: 0.01,
          when: (o) => o.find !== "rate",
        },
      ],
    },
    async run(_, o) {
      const { per } = s.rate;
      const pick = (): [number, number, number] => {
        if (o.find === "rate") {
          const t = num(o.top, s.top.label, 0, 1e13);
          const b = num(o.bottom, s.bottom.label, 0, 1e13);
          if (b === 0) throw new ToolError(`${s.bottom.label} must be more than 0.`);
          return [t, b, (t / b) * per];
        }
        if (o.find === "top") {
          const b = num(o.bottom, s.bottom.label, 0, 1e13);
          const r = num(o.rate, s.rate.label, 0, 1e9);
          return [(r * b) / per, b, r];
        }
        if (o.find === "bottom") {
          const t = num(o.top, s.top.label, 0, 1e13);
          const r = num(o.rate, s.rate.label, 0, 1e9);
          if (r === 0) throw new ToolError(`${s.rate.label} must be more than 0.`);
          return [t, (t * per) / r, r];
        }
        throw new ToolError("Pick what to find.");
      };
      const [top, bottom, rate] = pick();
      const shown = {
        rate: `${fmt(rate, s.rate.unit !== "%")}${s.rate.unit === "%" ? "%" : ""}`,
        top: fmt(top, s.top.money),
        bottom: fmt(bottom, s.bottom.money),
      };
      const label = { rate: s.rate.label, top: s.top.label, bottom: s.bottom.label }[o.find as "rate"];
      return {
        primary: { label, value: shown[o.find as "rate"] },
        rows: [
          [s.top.label, shown.top],
          [s.bottom.label, shown.bottom],
          [s.rate.label, shown.rate],
          ...(s.extra?.(top, bottom, rate) ?? []),
        ].filter(([l]) => l !== label) as [string, string][],
      };
    },
    examples: s.examples,
  });
