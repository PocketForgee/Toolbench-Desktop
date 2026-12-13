// A dated log kept in SQLite (records table): add, edit and delete entries, a line chart, a summary, CSV export.
import { useEffect, useMemo, useState } from "react";
import { db } from "../../core/db";
import type { LogRecord, LogSpec } from "../../core/types";
import { ActionBar } from "../../shell/frame";
import { About, errorText, saveText, type AnyDef } from "../../templates/common";
import { confirmBox } from "../../ui/feedback";
import { BottomSheet, Button, Card, Empty, Section } from "../../ui/kit";
import { fromLocalInput, localInput, readForm, series, toCsv } from "./log";

/** Read outside render, so the add form opens at the current time. */
const clockNow = () => Date.now();

const COLORS = ["var(--color-accent)", "var(--color-ink)", "var(--color-ok)", "var(--color-bad)"];

function Chart({ recs, spec }: { recs: LogRecord[]; spec: NonNullable<LogSpec["chart"]>; fields: LogSpec["fields"] }) {
  const lines = spec.keys.map((k) => series(recs, k));
  const all = lines.flat();
  if (all.length < 2) return null;
  const t0 = Math.min(...all.map((p) => p.at));
  const t1 = Math.max(...all.map((p) => p.at));
  const lo = Math.min(...all.map((p) => p.v));
  const hi = Math.max(...all.map((p) => p.v));
  const pad = (hi - lo) * 0.1 || 1;
  const [W, H] = [320, 120];
  const x = (t: number) => (t1 === t0 ? W / 2 : ((t - t0) / (t1 - t0)) * W);
  const y = (v: number) => H - ((v - (lo - pad)) / (hi - lo + 2 * pad)) * H;
  return (
    <figure style={{ margin: 0 }}>
      <svg
        viewBox={`-30 -6 ${W + 36} ${H + 22}`}
        width="100%"
        role="img"
        aria-label={`Chart of ${spec.keys.join(", ")} over time`}
      >
        {[lo, (lo + hi) / 2, hi].map((v) => (
          <g key={v}>
            <line x1={0} x2={W} y1={y(v)} y2={y(v)} stroke="var(--color-line)" strokeWidth={0.5} />
            <text x={-4} y={y(v) + 3} fontSize={8} textAnchor="end" fill="currentColor" opacity={0.7}>
              {+v.toFixed(1)}
            </text>
          </g>
        ))}
        {lines.map((pts, i) => (
          <g key={i}>
            <polyline
              points={pts.map((p) => `${x(p.at)},${y(p.v)}`).join(" ")}
              fill="none"
              stroke={COLORS[i % 4]}
              strokeWidth={1.5}
            />
            {pts.length < 60 &&
              pts.map((p) => <circle key={p.at} cx={x(p.at)} cy={y(p.v)} r={2} fill={COLORS[i % 4]} />)}
          </g>
        ))}
        <text x={0} y={H + 14} fontSize={8} fill="currentColor" opacity={0.7}>
          {new Date(t0).toLocaleDateString()}
        </text>
        <text x={W} y={H + 14} fontSize={8} textAnchor="end" fill="currentColor" opacity={0.7}>
          {new Date(t1).toLocaleDateString()}
        </text>
      </svg>
    </figure>
  );
}

export default function LogStudio({ def }: { def: AnyDef }) {
  const spec = def.log!;
  const [recs, setRecs] = useState<LogRecord[] | null>(null);
  const [editing, setEditing] = useState<{
    id: number | null;
    at: string;
    form: Record<string, string | boolean>;
  } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const [now] = useState(() => Date.now());

  useEffect(() => {
    let live = true;
    db.recList(def.id, 0, Number.MAX_SAFE_INTEGER).then(
      (rs) => live && setRecs(rs.map((r) => ({ id: r.id, at: r.at, data: JSON.parse(r.data) as LogRecord["data"] }))),
      (e) => live && setErr(errorText(e)),
    );
    return () => {
      live = false;
    };
  }, [def.id, tick]);

  const sorted = useMemo(() => [...(recs ?? [])].sort((a, b) => b.at - a.at), [recs]);
  const summary = useMemo(() => (recs?.length && spec.summary ? spec.summary(recs, now) : []), [recs, spec, now]);

  const open = (r?: LogRecord) =>
    setEditing({
      id: r?.id ?? null,
      at: localInput(r?.at ?? clockNow()),
      form: Object.fromEntries(
        spec.fields.map((f) => [
          f.key,
          r ? (f.type === "toggle" ? !!r.data[f.key] : String(r.data[f.key] ?? "")) : f.type === "toggle" ? false : "",
        ]),
      ),
    });
  const save = async () => {
    if (!editing) return;
    const data = readForm(spec.fields, editing.form);
    if (typeof data === "string") return setErr(data);
    const at = fromLocalInput(editing.at);
    if (!Number.isFinite(at)) return setErr("Pick a date and time.");
    try {
      await db.recPut(def.id, editing.id, at, JSON.stringify(spec.derive ? spec.derive(data) : data));
      setEditing(null);
      setErr(null);
      setTick((t) => t + 1);
    } catch (e) {
      setErr(errorText(e));
    }
  };
  const remove = async (r: LogRecord) => {
    if (!(await confirmBox(`Delete this ${spec.noun}?`, "It can't be brought back.", "Delete"))) return;
    await db.recDelete(r.id);
    setEditing(null);
    setTick((t) => t + 1);
  };
  const line = (r: LogRecord) =>
    spec.line?.(r) ??
    spec.fields
      .filter((f) => r.data[f.key] !== undefined && r.data[f.key] !== "" && f.type !== "toggle")
      .map((f) => {
        const v = r.data[f.key];
        const shown = f.type === "select" ? (f.choices?.find(([k]) => k === v)?.[1] ?? v) : v;
        return `${shown}${f.unit ? ` ${f.unit}` : ""}`;
      })
      .join(" · ");

  return (
    <>
      <main className="main screen" style={{ paddingBottom: 200 }}>
        <About def={def} />
        {spec.note && <p className="what">{spec.note}</p>}
        {summary.length > 0 && (
          <Card>
            <dl style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: "6px 16px", margin: 0 }}>
              {summary.map(([k, v]) => (
                <div key={k} style={{ display: "contents" }}>
                  <dt>{k}</dt>
                  <dd className="num" style={{ margin: 0, textAlign: "right", fontWeight: 600 }}>
                    {v}
                  </dd>
                </div>
              ))}
            </dl>
          </Card>
        )}
        {spec.chart && recs && <Chart recs={recs} spec={spec.chart} fields={spec.fields} />}
        <Section title={`Entries (${sorted.length})`}>
          {recs && !sorted.length && (
            <Empty title={`No ${spec.noun}s yet`}>Tap Add to log the first one. It stays on this device.</Empty>
          )}
          <ul className="list">
            {sorted.map((r) => {
              const flag = spec.flag?.(r);
              return (
                <li key={r.id}>
                  <button
                    type="button"
                    className="row"
                    onClick={() => open(r)}
                    style={{ display: "block", width: "100%", textAlign: "left", padding: "10px 4px" }}
                  >
                    <span className="what num">
                      {new Date(r.at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}
                    </span>
                    {flag && (
                      <strong style={{ marginLeft: 8, color: "var(--color-bad)" }} className="s">
                        {flag}
                      </strong>
                    )}
                    <br />
                    <span className="num">{line(r)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </Section>
        {err && !editing && (
          <p className="err-inline" role="alert">
            {err}
          </p>
        )}
      </main>
      <BottomSheet
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing?.id ? `Edit ${spec.noun}` : `Add a ${spec.noun}`}
      >
        {editing && (
          <div style={{ display: "grid", gap: 12 }}>
            <label className="field">
              <span>When</span>
              <input
                className="input num"
                type="datetime-local"
                value={editing.at}
                onChange={(e) => setEditing({ ...editing, at: e.target.value })}
              />
            </label>
            {spec.fields.map((f) => {
              const v = editing.form[f.key];
              const set = (x: string | boolean) => setEditing({ ...editing, form: { ...editing.form, [f.key]: x } });
              if (f.type === "toggle")
                return (
                  <label key={f.key} className="field" style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    <input type="checkbox" checked={!!v} onChange={(e) => set(e.target.checked)} />
                    <span>{f.label}</span>
                  </label>
                );
              if (f.type === "select")
                return (
                  <label key={f.key} className="field">
                    <span>{f.label}</span>
                    <select className="input" value={String(v)} onChange={(e) => set(e.target.value)}>
                      <option value="">Choose…</option>
                      {f.choices!.map(([k, l]) => (
                        <option key={k} value={k}>
                          {l}
                        </option>
                      ))}
                    </select>
                  </label>
                );
              return (
                <label key={f.key} className="field">
                  <span>
                    {f.label}
                    {f.unit ? ` (${f.unit})` : ""}
                  </span>
                  <input
                    className={f.type === "number" ? "input num" : "input"}
                    inputMode={f.type === "number" ? "decimal" : undefined}
                    placeholder={f.placeholder}
                    value={String(v)}
                    onChange={(e) => set(e.target.value)}
                  />
                </label>
              );
            })}
            {err && (
              <p className="err-inline" role="alert">
                {err}
              </p>
            )}
            <div style={{ display: "flex", gap: 8 }}>
              {editing.id != null && (
                <Button onClick={() => void remove(sorted.find((r) => r.id === editing.id)!)}>Delete</Button>
              )}
              <Button variant="primary" grow onClick={() => void save()}>
                Save
              </Button>
            </div>
          </div>
        )}
      </BottomSheet>
      <ActionBar>
        <Button
          disabled={!sorted.length}
          onClick={() => void saveText(`${def.id}.csv`, toCsv(spec.fields, recs ?? []), "text/csv")}
        >
          Export CSV
        </Button>
        <Button variant="primary" grow onClick={() => open()}>
          Add
        </Button>
      </ActionBar>
    </>
  );
}
