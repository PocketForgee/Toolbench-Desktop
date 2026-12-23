// Gantt Chart Maker: a task table (start or "after", days, % done) and the chart drawn from it.
import { useMemo, useState } from "react";
import { ActionBar } from "../../shell/frame";
import { saveText, type AnyDef } from "../../templates/common";
import { Button, Section, Select } from "../../ui/kit";
import { DocBar, DocStudio, type EditorProps } from "../kit/DocStudio";
import { fileName } from "../kit/export";
import { isoDay } from "../kit/log";
import { PanZoom } from "../kit/PanZoom";
import type { DocSpec } from "../kit/useDoc";
import { ganttCsv, ganttInner, ganttSvg, type GanttDoc, type Task } from "./ganttModel";
import { SaveImage } from "./SaveImage";

let seq = 0;
const tid = () => `t${Date.now().toString(36)}${(seq++).toString(36)}`;

const SPEC: DocSpec<GanttDoc> = {
  tool: "gantt-chart-maker",
  schema: 1,
  blank: () => {
    const a = tid();
    const b = tid();
    return {
      title: "",
      tasks: [
        { id: a, name: "Plan", start: isoDay(), days: 5, done: 0 },
        { id: b, name: "Build", start: isoDay(), days: 10, done: 0, after: a },
        { id: tid(), name: "Launch", start: isoDay(), days: 0, done: 0, after: b },
      ],
    };
  },
  title: (d) => d.title,
};

function Editor({ api, close }: EditorProps<GanttDoc>) {
  const d = api.doc;
  const [today] = useState(() => isoDay());
  const g = useMemo(() => ganttInner(d, today), [d, today]);
  const set = (id: string, patch: Partial<Task>, key?: string) =>
    api.set({ ...d, tasks: d.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)) }, key);
  const name = fileName(d.title, "gantt-chart");
  return (
    <>
      <main className="main screen" style={{ paddingBottom: 160 }}>
        <DocBar api={api} close={close} />
        <input
          className="field"
          aria-label="Project name"
          placeholder="Project name"
          value={d.title}
          onChange={(e) => api.set({ ...d, title: e.target.value }, "title")}
          style={{ fontWeight: 600, marginBottom: 8 }}
        />
        <PanZoom label={`Gantt chart of ${d.tasks.length} tasks`} box={g.box} height="40vh">
          <g dangerouslySetInnerHTML={{ __html: g.inner }} />
        </PanZoom>
        <div className="ws-side ws-even">
          <Section title={`Tasks (${d.tasks.length})`}>
            {d.tasks.map((t, i) => (
              <div key={t.id} className="card" style={{ padding: 12, marginBottom: 8, display: "grid", gap: 8 }}>
                <div style={{ display: "flex", gap: 8 }}>
                  <input
                    className="field"
                    aria-label={`Task ${i + 1} name`}
                    value={t.name}
                    placeholder="Task"
                    onChange={(e) => set(t.id, { name: e.target.value }, `n${t.id}`)}
                  />
                  <Button
                    aria-label={`Move ${t.name} up`}
                    disabled={!i}
                    onClick={() => {
                      const tasks = [...d.tasks];
                      [tasks[i - 1], tasks[i]] = [tasks[i]!, tasks[i - 1]!];
                      api.set({ ...d, tasks });
                    }}
                  >
                    ↑
                  </Button>
                  <Button
                    aria-label={`Delete ${t.name}`}
                    onClick={() =>
                      api.set({
                        ...d,
                        tasks: d.tasks
                          .filter((x) => x.id !== t.id)
                          .map((x) => (x.after === t.id ? { ...x, after: undefined } : x)),
                      })
                    }
                  >
                    ×
                  </Button>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                  <label className="lf">
                    <span>Starts</span>
                    <Select
                      label="Starts"
                      value={t.after ?? ""}
                      options={[
                        ["", "On a date"],
                        ...d.tasks
                          .filter((o) => o.id !== t.id)
                          .map((o): [string, string] => [o.id, `After ${o.name || "untitled"}`]),
                      ]}
                      onChange={(v) => set(t.id, { after: v || undefined })}
                    />
                  </label>
                  {!t.after ? (
                    <label className="lf">
                      <span>Date</span>
                      <input
                        type="date"
                        className="field num"
                        value={t.start}
                        onChange={(e) => e.target.value && set(t.id, { start: e.target.value })}
                      />
                    </label>
                  ) : (
                    <span />
                  )}
                  <label className="lf">
                    <span>Days (0 = milestone)</span>
                    <input
                      className="field num"
                      inputMode="numeric"
                      value={String(t.days)}
                      onChange={(e) =>
                        set(
                          t.id,
                          { days: Math.min(3650, Math.max(0, Math.round(Number(e.target.value)) || 0)) },
                          `d${t.id}`,
                        )
                      }
                    />
                  </label>
                  <label className="lf">
                    <span>Done %</span>
                    <input
                      className="field num"
                      inputMode="numeric"
                      value={String(t.done)}
                      onChange={(e) =>
                        set(
                          t.id,
                          { done: Math.min(100, Math.max(0, Math.round(Number(e.target.value)) || 0)) },
                          `p${t.id}`,
                        )
                      }
                    />
                  </label>
                </div>
              </div>
            ))}
            <Button
              onClick={() => {
                const last = d.tasks[d.tasks.length - 1];
                api.set({
                  ...d,
                  tasks: [...d.tasks, { id: tid(), name: "", start: isoDay(), days: 5, done: 0, after: last?.id }],
                });
              }}
            >
              Add task
            </Button>
          </Section>
        </div>
      </main>
      <ActionBar>
        <Button disabled={!d.tasks.length} onClick={() => void saveText(`${name}.csv`, ganttCsv(d), "text/csv")}>
          CSV
        </Button>
        <SaveImage svg={() => ganttSvg(d)} name={name} disabled={!d.tasks.length} />
      </ActionBar>
    </>
  );
}

export default function Gantt({ def }: { def: AnyDef }) {
  return <DocStudio def={def} spec={SPEC} Editor={Editor} noun="chart" />;
}
