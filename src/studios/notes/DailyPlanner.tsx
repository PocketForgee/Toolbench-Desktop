// Daily Planner: one page per day with three priorities, an hour-by-hour plan and notes; saved as you type and
// printable as an A4 page.
import { useState } from "react";
import { ActionBar } from "../../shell/frame";
import { errorText, type AnyDef } from "../../templates/common";
import { toast } from "../../ui/feedback";
import { Button, Section, Segmented } from "../../ui/kit";
import { DocBar, DocStudio, type EditorProps } from "../kit/DocStudio";
import { savePdf } from "../kit/export";
import { isoDay, longDay } from "../kit/log";
import type { DocSpec } from "../kit/useDoc";
import { planPdf, type Plan } from "./plan";

const SPEC: DocSpec<Plan> = {
  tool: "daily-planner",
  schema: 1,
  blank: () => ({
    date: isoDay(),
    top: ["", "", ""],
    done: [false, false, false],
    hours: {},
    notes: "",
    start: 7,
    end: 21,
  }),
  title: (p) => `Plan for ${p.date}`,
};

function Editor({ api, close }: EditorProps<Plan>) {
  const d = api.doc;
  const [busy, setBusy] = useState(false);
  const hours = Array.from({ length: d.end - d.start + 1 }, (_, i) => d.start + i);
  const pdf = async () => {
    setBusy(true);
    try {
      await savePdf(planPdf(d));
    } catch (e) {
      toast("Couldn't make the PDF", errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <main className="main screen" style={{ paddingBottom: 160 }}>
        <DocBar api={api} close={close} title={longDay(d.date)} />
        <label className="lf">
          <span>Day</span>
          <input
            type="date"
            className="field num"
            value={d.date}
            onChange={(e) => e.target.value && api.set({ ...d, date: e.target.value })}
          />
        </label>
        <Section title="Top three">
          {d.top.map((t, i) => (
            <div key={i} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
              <input
                type="checkbox"
                aria-label={`Priority ${i + 1} done`}
                checked={d.done[i]}
                style={{ width: 24, height: 24, flex: "none" }}
                onChange={() => api.set({ ...d, done: d.done.map((x, j) => (j === i ? !x : x)) })}
              />
              <input
                className="field"
                aria-label={`Priority ${i + 1}`}
                placeholder={["The one thing that matters most", "Second", "Third"][i]}
                value={t}
                onChange={(e) => api.set({ ...d, top: d.top.map((x, j) => (j === i ? e.target.value : x)) }, `top${i}`)}
              />
            </div>
          ))}
        </Section>
        <Section
          title="Schedule"
          right={
            <Segmented<string>
              label="Day starts"
              value={String(d.start)}
              choices={[
                ["5", "5 am"],
                ["7", "7 am"],
                ["9", "9 am"],
              ]}
              onChange={(v) => api.set({ ...d, start: Number(v) })}
            />
          }
        >
          {hours.map((h) => (
            <div key={h} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
              <span className="num what" style={{ width: 52, flex: "none" }}>
                {String(h).padStart(2, "0")}:00
              </span>
              <input
                className="field"
                aria-label={`${h}:00`}
                value={d.hours[h] ?? ""}
                onChange={(e) => api.set({ ...d, hours: { ...d.hours, [h]: e.target.value } }, `h${h}`)}
              />
            </div>
          ))}
        </Section>
        <Section title="Notes">
          <textarea
            className="field"
            aria-label="Notes"
            rows={5}
            value={d.notes}
            onChange={(e) => api.set({ ...d, notes: e.target.value }, "notes")}
          />
        </Section>
      </main>
      <ActionBar>
        <Button variant="primary" grow disabled={busy} onClick={() => void pdf()}>
          {busy ? "Making PDF…" : "Save PDF to print"}
        </Button>
      </ActionBar>
    </>
  );
}

export default function DailyPlanner({ def }: { def: AnyDef }) {
  return <DocStudio def={def} spec={SPEC} Editor={Editor} noun="day" />;
}
