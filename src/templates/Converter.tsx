// A value in one unit → the same value in every unit of its group (PHASE-02 step 5).
import { PC } from "../ui/motion";
import { useEffect, useId, useState } from "react";
import { fmtSig } from "../core/format";
import { Card, IconButton, List, Section, Segmented, Select } from "../ui/kit";
import { About, copyText, errorText, lightCtx, type AnyDef } from "./common";

export interface ConvertInput {
  group: string;
  value: number;
  from: string;
  to: string;
}

export function Converter({ def }: { def: AnyDef }) {
  const groups = def.converter!.groups;
  const keys = Object.keys(groups);
  const id = useId();
  const [group, setGroup] = useState(keys[0]!);
  const units = groups[group]!.units;
  const [from, setFrom] = useState(units[0]![0]);
  const [to, setTo] = useState(units[1]![0]);
  const [text, setText] = useState("1");
  const [rows, setRows] = useState<[string, string, number][]>([]);
  const [err, setErr] = useState<string | null>(null);
  const value = Number(text.replace(/,/g, "").replace(/−/g, "-"));

  useEffect(() => {
    let live = true;
    Promise.all(
      units.map(([u, label]) =>
        def
          .run({ group, value, from, to: u } satisfies ConvertInput, {}, lightCtx())
          .then((n: number) => [u, label, n] as [string, string, number]),
      ),
    ).then(
      (r) => live && (setRows(r), setErr(null)),
      (e) => live && (setRows([]), setErr(errorText(e))),
    );
    return () => {
      live = false;
    };
  }, [def, group, value, from, units]);

  const pick = (g: string) => {
    setGroup(g);
    setFrom(groups[g]!.units[0]![0]);
    setTo(groups[g]!.units[1]![0]);
  };
  const main = rows.find((r) => r[0] === to);
  const select = (label: string, v: string, set: (v: string) => void) => (
    <label style={{ flex: 1 }}>
      <span className="vh">{label}</span>
      <Select label={label} value={v} options={units} onChange={set} />
    </label>
  );

  return (
    <main className="main screen">
      <About def={def} />
      {keys.length > 1 && (
        <div className="scrollx ws-wide" style={{ margin: "0 -16px", padding: "0 16px 4px" }}>
          <div style={{ minWidth: keys.length * 84 }}>
            <Segmented label="Measure" value={group} choices={keys.map((k) => [k, groups[k]!.label])} onChange={pick} />
          </div>
        </div>
      )}
      <Card className={keys.length > 1 ? "result mt-4" : "result"}>
        <label htmlFor={id} className="vh">
          Value
        </label>
        <input
          id={id}
          className="field num"
          inputMode="decimal"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 12 }}>
          {select("From", from, setFrom)}
          <IconButton
            icon={PC ? "convert" : "flow"}
            label="Swap units"
            onClick={() => {
              setFrom(to);
              setTo(from);
            }}
          />
          {select("To", to, setTo)}
        </div>
        <div role="status" aria-live="polite" style={{ marginTop: 16 }}>
          {err ? (
            <p className="err-inline" role="alert">
              {err}
            </p>
          ) : (
            main && (
              <button
                type="button"
                className="big num"
                style={{ textAlign: "left" }}
                onClick={() => copyText(String(main[2]))}
              >
                {fmtSig(main[2])}
                <span className="vh">, tap to copy</span>
              </button>
            )
          )}
        </div>
      </Card>
      <div className="ws-side ws-even">
        {!err && (
          <Section title="In every unit">
            <Card>
              <List>
                {rows.map(([u, label, n]) => (
                  <li key={u}>
                    <button
                      type="button"
                      className="row"
                      onClick={() => copyText(String(n))}
                      aria-label={`Copy ${fmtSig(n)} ${label}`}
                    >
                      <span className="tx">
                        <span className="t">{label}</span>
                      </span>
                      <span className="w num" style={{ color: "var(--ink)" }}>
                        {fmtSig(n)}
                      </span>
                    </button>
                  </li>
                ))}
              </List>
            </Card>
          </Section>
        )}
      </div>
    </main>
  );
}
