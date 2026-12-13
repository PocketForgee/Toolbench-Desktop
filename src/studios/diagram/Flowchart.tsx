// Flowchart Maker: list the steps, pick each one's shape and where it goes (a decision has Yes and No), and the
// chart is drawn and laid out for you. Save as PNG, SVG or Mermaid code.
import { useMemo } from "react";
import { ActionBar } from "../../shell/frame";
import { saveText, type AnyDef } from "../../templates/common";
import { Button, Section, Segmented } from "../../ui/kit";
import { DocBar, DocStudio, type EditorProps } from "../kit/DocStudio";
import { fileName } from "../kit/export";
import type { DocSpec } from "../kit/useDoc";
import * as F from "./flow";
import { MermaidView, useMermaid } from "./MermaidView";
import { SaveImage } from "./SaveImage";

const SPEC: DocSpec<F.Flow> = { tool: "flowchart-maker", schema: 1, blank: F.blankFlow, title: (f) => f.title };

const SHAPES: [F.Shape, string][] = [
  ["start", "Start"],
  ["step", "Step"],
  ["decision", "Question (yes / no)"],
  ["io", "Input or output"],
  ["end", "End"],
];

type Pick = (id: string, k: "next" | "yes" | "no", v: string | undefined) => void;

function Target({
  f,
  s,
  k,
  label,
  pick,
}: {
  f: F.Flow;
  s: F.Step;
  k: "next" | "yes" | "no";
  label: string;
  pick: Pick;
}) {
  return (
    <label className="lf">
      <span>{label}</span>
      <select className="field" value={s[k] ?? ""} onChange={(e) => pick(s.id, k, e.target.value || undefined)}>
        <option value="">Nowhere</option>
        {f.steps
          .filter((o) => o.id !== s.id)
          .map((o, i) => (
            <option key={o.id} value={o.id}>
              {i + 1}. {o.text || "untitled"}
            </option>
          ))}
      </select>
    </label>
  );
}

function Editor({ api, close }: EditorProps<F.Flow>) {
  const f = api.doc;
  const code = useMemo(() => F.toMermaid(f), [f]);
  const got = useMermaid(code);
  const set = (id: string, patch: Partial<F.Step>, key?: string) =>
    api.set({ ...f, steps: f.steps.map((s) => (s.id === id ? { ...s, ...patch } : s)) }, key);
  const pick: Pick = (id, k, v) => set(id, { [k]: v });
  const name = fileName(f.title, "flowchart");
  return (
    <>
      <main className="main screen" style={{ paddingBottom: 160 }}>
        <DocBar api={api} close={close} />
        <input
          className="field"
          aria-label="Chart name"
          placeholder="Chart name"
          value={f.title}
          onChange={(e) => api.set({ ...f, title: e.target.value }, "title")}
          style={{ fontWeight: 600, marginBottom: 8 }}
        />
        <MermaidView got={got} label={`Flowchart with ${f.steps.length} steps`} />
        <div style={{ margin: "8px 0" }}>
          <Segmented<"TD" | "LR">
            label="Direction"
            value={f.dir}
            choices={[
              ["TD", "Top to bottom"],
              ["LR", "Left to right"],
            ]}
            onChange={(dir) => api.set({ ...f, dir })}
          />
        </div>
        <Section title={`Steps (${f.steps.length})`}>
          {f.steps.map((s, i) => (
            <div key={s.id} className="card" style={{ padding: 12, marginBottom: 8, display: "grid", gap: 8 }}>
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <span className="num what">{i + 1}.</span>
                <input
                  className="field"
                  aria-label={`Step ${i + 1} text`}
                  value={s.text}
                  placeholder="What happens"
                  onChange={(e) => set(s.id, { text: e.target.value }, `t${s.id}`)}
                />
                <Button aria-label={`Delete step ${i + 1}`} onClick={() => api.set(F.removeStep(f, s.id))}>
                  ×
                </Button>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                <label className="lf">
                  <span>Shape</span>
                  <select
                    className="field"
                    value={s.shape}
                    onChange={(e) => set(s.id, { shape: e.target.value as F.Shape })}
                  >
                    {SHAPES.map(([k, l]) => (
                      <option key={k} value={k}>
                        {l}
                      </option>
                    ))}
                  </select>
                </label>
                {s.shape === "decision" ? (
                  <>
                    <Target f={f} s={s} k="yes" label="If yes, go to" pick={pick} />
                    <Target f={f} s={s} k="no" label="If no, go to" pick={pick} />
                  </>
                ) : s.shape !== "end" ? (
                  <Target f={f} s={s} k="next" label="Then go to" pick={pick} />
                ) : null}
              </div>
              <Button onClick={() => api.set(F.insertStep(f, s.id))}>Add a step after</Button>
            </div>
          ))}
          {!f.steps.length && (
            <Button onClick={() => api.set(F.insertStep(f, null, "start"))}>Add the first step</Button>
          )}
        </Section>
      </main>
      <ActionBar>
        <Button onClick={() => void saveText(`${name}.mmd`, code, "text/plain")}>Mermaid</Button>
        <SaveImage svg={() => got?.svg ?? ""} name={name} disabled={!got?.svg || got.code !== code} />
      </ActionBar>
    </>
  );
}

export default function Flowchart({ def }: { def: AnyDef }) {
  return <DocStudio def={def} spec={SPEC} Editor={Editor} noun="chart" />;
}
