// Pure timing for the phase timers (breathing, eye rest, fasting, intervals, pomodoro, countdown).
// Time comes from the clock, never from counting ticks, so a backgrounded app shows the right phase on return.
import type { OptionField } from "../../core/types";

export type Kind = "in" | "hold" | "out" | "work" | "rest" | "fast" | "eat" | "plain";
export type Phase = { label: string; secs: number; kind: Kind };
export type Plan = { phases: Phase[]; rounds: number; warmup: number };
export type At =
  | { done: true; total: number }
  | {
      done: false;
      phase: Phase;
      index: number;
      round: number;
      left: number;
      inPhase: number;
      warm: boolean;
      total: number;
    };

const n = (v: unknown, lo: number, hi: number, dflt: number) =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : dflt;

/** Where a plan is `t` seconds after it started. Rounds = Infinity repeats for ever. */
export function at(plan: Plan, t: number): At {
  const cycle = plan.phases.reduce((s, p) => s + p.secs, 0);
  const total = plan.warmup + cycle * plan.rounds;
  if (t < plan.warmup)
    return {
      done: false,
      phase: { label: "Get ready", secs: plan.warmup, kind: "plain" },
      index: -1,
      round: 0,
      left: plan.warmup - t,
      inPhase: t,
      warm: true,
      total,
    };
  if (t >= total || cycle <= 0) return { done: true, total };
  const u = t - plan.warmup;
  const round = Math.floor(u / cycle);
  let off = u - round * cycle;
  let i = 0;
  while (off >= plan.phases[i]!.secs) off -= plan.phases[i++]!.secs;
  const phase = plan.phases[i]!;
  return { done: false, phase, index: i, round: round + 1, left: phase.secs - off, inPhase: off, warm: false, total };
}

/** mm:ss, or h:mm:ss from an hour. */
export function clock(secs: number) {
  const s = Math.max(0, Math.ceil(secs - 1e-9));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const mm = String(m).padStart(h ? 2 : 1, "0");
  return h ? `${h}:${mm}:${String(r).padStart(2, "0")}` : `${mm}:${String(r).padStart(2, "0")}`;
}

export type TimerSpec = {
  fields: OptionField[];
  defaults: Record<string, unknown>;
  plan(o: Record<string, unknown>): Plan;
  big?: "circle";
};

const BREATH: Record<string, [string, number[]]> = {
  box: ["Box 4-4-4-4", [4, 4, 4, 4]],
  "478": ["4-7-8", [4, 7, 8, 0]],
  coherent: ["Coherent 5-5", [5, 0, 5, 0]],
  calm: ["Longer out 4-6", [4, 0, 6, 0]],
};

export const SPECS: Record<string, TimerSpec> = {
  "breathing-exercise-box-4-7-8": {
    big: "circle",
    defaults: { pattern: "box", rounds: 4 },
    fields: [
      {
        key: "pattern",
        label: "Pattern",
        type: "segmented",
        choices: Object.entries(BREATH).map(([k, v]) => [k, v[0]]),
      },
      { key: "rounds", label: "Rounds", type: "number", min: 1, max: 50, step: 1 },
    ],
    plan(o) {
      const [i, h1, x, h2] = (BREATH[String(o.pattern)] ?? BREATH.box!)[1];
      const ph: Phase[] = [
        { label: "Breathe in", secs: i!, kind: "in" },
        { label: "Hold", secs: h1!, kind: "hold" },
        { label: "Breathe out", secs: x!, kind: "out" },
        { label: "Hold", secs: h2!, kind: "hold" },
      ];
      return { phases: ph.filter((p) => p.secs > 0), rounds: n(o.rounds, 1, 50, 4), warmup: 3 };
    },
  },
  "eye-rest-timer-20-20-20": {
    defaults: { work: 20, rest: 20 },
    fields: [
      { key: "work", label: "Screen time", type: "number", min: 1, max: 120, step: 1, unit: "minutes" },
      { key: "rest", label: "Look 20 ft (6 m) away for", type: "number", min: 5, max: 120, step: 5, unit: "seconds" },
    ],
    plan: (o) => ({
      phases: [
        { label: "Screen time", secs: n(o.work, 1, 120, 20) * 60, kind: "work" },
        { label: "Look 20 feet away", secs: n(o.rest, 5, 120, 20), kind: "rest" },
      ],
      rounds: Infinity,
      warmup: 0,
    }),
  },
  "intermittent-fasting-timer": {
    defaults: { fast: 16 },
    fields: [
      {
        key: "fast",
        label: "Fasting hours",
        type: "segmented",
        choices: [
          [12, "12:12"],
          [14, "14:10"],
          [16, "16:8"],
          [18, "18:6"],
          [20, "20:4"],
          [23, "23:1"],
        ],
      },
    ],
    plan(o) {
      const f = n(Number(o.fast), 1, 23, 16);
      return {
        phases: [
          { label: "Fasting", secs: f * 3600, kind: "fast" },
          { label: "Eating window", secs: (24 - f) * 3600, kind: "eat" },
        ],
        rounds: Infinity,
        warmup: 0,
      };
    },
  },
  "interval-timer-hiit-tabata": {
    defaults: { preset: "tabata", work: 20, rest: 10, rounds: 8 },
    fields: [
      {
        key: "preset",
        label: "Preset",
        type: "segmented",
        choices: [
          ["tabata", "Tabata 20/10 × 8"],
          ["hiit", "HIIT 40/20 × 10"],
          ["emom", "EMOM 60 × 10"],
          ["custom", "Custom"],
        ],
      },
      {
        key: "work",
        label: "Work",
        type: "number",
        min: 5,
        max: 600,
        step: 5,
        unit: "s",
        when: (o) => o.preset === "custom",
      },
      {
        key: "rest",
        label: "Rest",
        type: "number",
        min: 0,
        max: 600,
        step: 5,
        unit: "s",
        when: (o) => o.preset === "custom",
      },
      { key: "rounds", label: "Rounds", type: "number", min: 1, max: 100, step: 1, when: (o) => o.preset === "custom" },
    ],
    plan(o) {
      const P: Record<string, [number, number, number]> = {
        tabata: [20, 10, 8],
        hiit: [40, 20, 10],
        emom: [60, 0, 10],
      };
      const [w, r, k] = P[String(o.preset)] ?? [n(o.work, 5, 600, 20), n(o.rest, 0, 600, 10), n(o.rounds, 1, 100, 8)];
      const ph: Phase[] = [
        { label: "Work", secs: w, kind: "work" },
        { label: "Rest", secs: r, kind: "rest" },
      ];
      return { phases: ph.filter((p) => p.secs > 0), rounds: k, warmup: 10 };
    },
  },
  "pomodoro-timer": {
    defaults: { focus: 25, short: 5, long: 15, every: 4 },
    fields: [
      { key: "focus", label: "Focus", type: "number", min: 1, max: 180, step: 1, unit: "min" },
      { key: "short", label: "Short break", type: "number", min: 1, max: 60, step: 1, unit: "min" },
      { key: "long", label: "Long break", type: "number", min: 1, max: 120, step: 1, unit: "min" },
      { key: "every", label: "Long break after", type: "number", min: 2, max: 10, step: 1, unit: "focus sessions" },
    ],
    plan(o) {
      const k = n(o.every, 2, 10, 4);
      const ph: Phase[] = [];
      for (let i = 1; i <= k; i++) {
        ph.push({ label: `Focus ${i} of ${k}`, secs: n(o.focus, 1, 180, 25) * 60, kind: "work" });
        ph.push(
          i === k
            ? { label: "Long break", secs: n(o.long, 1, 120, 15) * 60, kind: "rest" }
            : { label: "Short break", secs: n(o.short, 1, 60, 5) * 60, kind: "rest" },
        );
      }
      return { phases: ph, rounds: Infinity, warmup: 0 };
    },
  },
  "countdown-timer": {
    defaults: { h: 0, m: 5, s: 0 },
    fields: [
      { key: "h", label: "Hours", type: "number", min: 0, max: 99, step: 1 },
      { key: "m", label: "Minutes", type: "number", min: 0, max: 59, step: 1 },
      { key: "s", label: "Seconds", type: "number", min: 0, max: 59, step: 1 },
    ],
    plan: (o) => ({
      phases: [
        {
          label: "Time left",
          secs: Math.max(1, n(o.h, 0, 99, 0) * 3600 + n(o.m, 0, 59, 5) * 60 + n(o.s, 0, 59, 0)),
          kind: "plain",
        },
      ],
      rounds: 1,
      warmup: 0,
    }),
  },
};
