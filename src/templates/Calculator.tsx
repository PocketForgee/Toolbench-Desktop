// Fields → one headline figure, supporting rows and an optional table, live (PHASE-02 step 5).
import { useEffect, useState } from "react";
import { rich } from "../ui/rich";
import type { CalcResult } from "../core/types";
import { Card, Section } from "../ui/kit";
import { About, copyText, errorText, lightCtx, Options, Preview, previewOf, saveText, type AnyDef } from "./common";

/** RFC 4180: quote a cell holding a comma, quote or line break. Figures keep their display grouping. */
export const toCsv = (rows: string[][]) =>
  rows.map((r) => r.map((c) => (/[",\r\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(",")).join("\r\n") +
  "\r\n";

export function Calculator({ def }: { def: AnyDef }) {
  const [opts, setOpts] = useState(def.options?.defaults ?? {});
  const [out, setOut] = useState<CalcResult | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    def.run(null, opts, lightCtx()).then(
      (o: CalcResult) => live && (setOut(o), setErr(null)),
      (e: unknown) => live && (setOut(null), setErr(errorText(e))),
    );
    return () => {
      live = false;
    };
  }, [def, opts]);

  return (
    <main className="main screen">
      <About def={def} />
      <Card className="result">
        {out ? (
          <div role="status" aria-live="polite">
            <div className="big num">{out.primary.value}</div>
            <p className="what">{rich(out.primary.label)}</p>
            {out.rows?.map(([l, v]) => (
              <div key={l} className="kv" style={{ padding: "10px 0" }}>
                <span>{rich(l)}</span>
                <span className="num">{v}</span>
              </div>
            ))}
            {out.note && (
              <p className="what" style={{ marginTop: 12 }}>
                {rich(out.note)}
              </p>
            )}
          </div>
        ) : (
          <p role="alert" style={{ margin: 0, color: "var(--bad)" }}>
            {err ?? " "}
          </p>
        )}
      </Card>
      {out && <Preview boxes={previewOf(def, out, opts)} />}
      <div className="ws-lead">
        {def.options && (
          <Section title="Numbers">
            <Options fields={def.options.fields} value={opts} onChange={setOpts} />
          </Section>
        )}
      </div>
      {out?.table && (
        <Section
          title={out.table.caption}
          right={
            <span style={{ display: "flex", gap: 16, alignItems: "baseline" }}>
              <button
                type="button"
                className="lnk"
                onClick={() => copyText(toCsv([out.table!.head, ...out.table!.rows]))}
              >
                Copy
              </button>
              <button
                type="button"
                className="lnk"
                onClick={() => saveText(`${def.id}.csv`, toCsv([out.table!.head, ...out.table!.rows]), "text/csv")}
              >
                Save CSV
              </button>
            </span>
          }
        >
          <Card className="scrollx">
            <table className="table">
              <thead>
                <tr>
                  {out.table.head.map((h) => (
                    <th key={h} scope="col">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {out.table.rows.map((r, i) => (
                  <tr key={i}>
                    {r.map((c, j) => (
                      <td key={j}>{c}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </Section>
      )}
    </main>
  );
}
