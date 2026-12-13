// Flowchart Maker: steps with a shape and where each one goes next, written out as a Mermaid flowchart.

export type Shape = "start" | "step" | "decision" | "io" | "end";
export type Step = { id: string; text: string; shape: Shape; next?: string; yes?: string; no?: string };
export type Flow = { title: string; dir: "TD" | "LR"; steps: Step[] };

let seq = 0;
export const sid = () => `s${Date.now().toString(36)}${(seq++).toString(36)}`;

export function blankFlow(): Flow {
  const [a, b, c, e] = [sid(), sid(), sid(), sid()];
  return {
    title: "",
    dir: "TD",
    steps: [
      { id: a, text: "Start", shape: "start", next: b },
      { id: b, text: "Do the work", shape: "step", next: c },
      { id: c, text: "Is it right?", shape: "decision", yes: e, no: b },
      { id: e, text: "Done", shape: "end" },
    ],
  };
}

/** Mermaid's quoted label: quotes and angle brackets as entities, line breaks kept. */
const label = (s: string) =>
  `"${(s.trim() || " ").replace(/"/g, "#quot;").replace(/</g, "#lt;").replace(/>/g, "#gt;").replace(/\n/g, "<br>")}"`;

const SHAPE: Record<Shape, [string, string]> = {
  start: ["([", "])"],
  end: ["([", "])"],
  step: ["[", "]"],
  decision: ["{", "}"],
  io: ["[/", "/]"],
};

export function toMermaid(f: Flow) {
  const ids = new Map(f.steps.map((s, i) => [s.id, `n${i + 1}`]));
  const lines = [`flowchart ${f.dir}`];
  for (const s of f.steps) {
    const [o, c] = SHAPE[s.shape] ?? SHAPE.step;
    lines.push(`  ${ids.get(s.id)}${o}${label(s.text)}${c}`);
  }
  for (const s of f.steps) {
    const from = ids.get(s.id)!;
    if (s.shape === "decision") {
      if (s.yes && ids.has(s.yes)) lines.push(`  ${from} -->|Yes| ${ids.get(s.yes)}`);
      if (s.no && ids.has(s.no)) lines.push(`  ${from} -->|No| ${ids.get(s.no)}`);
    } else if (s.next && ids.has(s.next)) lines.push(`  ${from} --> ${ids.get(s.next)}`);
  }
  lines.push("  classDef ends fill:#bbd2ae,stroke:#2b2838", "  classDef ask fill:#edcb8a,stroke:#2b2838");
  const ends = f.steps.filter((s) => s.shape === "start" || s.shape === "end").map((s) => ids.get(s.id));
  const asks = f.steps.filter((s) => s.shape === "decision").map((s) => ids.get(s.id));
  if (ends.length) lines.push(`  class ${ends.join(",")} ends`);
  if (asks.length) lines.push(`  class ${asks.join(",")} ask`);
  return lines.join("\n");
}

/** Removes a step and every link to it. */
export const removeStep = (f: Flow, id: string): Flow => ({
  ...f,
  steps: f.steps
    .filter((s) => s.id !== id)
    .map((s) => ({
      ...s,
      next: s.next === id ? undefined : s.next,
      yes: s.yes === id ? undefined : s.yes,
      no: s.no === id ? undefined : s.no,
    })),
});

/** Adds a step after `after` (or at the end), linking the steps around it. */
export function insertStep(f: Flow, after: string | null, shape: Shape = "step", id = sid()): Flow {
  const i = after ? f.steps.findIndex((s) => s.id === after) : f.steps.length - 1;
  const prev = f.steps[i];
  const step: Step = { id, text: "", shape, next: prev && prev.shape !== "decision" ? prev.next : undefined };
  const steps = f.steps.map((s) => (prev && s.id === prev.id && s.shape !== "decision" ? { ...s, next: id } : s));
  steps.splice(i + 1, 0, step);
  return { ...f, steps };
}
