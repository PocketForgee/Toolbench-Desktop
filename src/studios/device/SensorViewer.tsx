// Sensor Viewer: every sensor the phone reports, and live values for the one tapped.
import { invoke } from "@tauri-apps/api/core";
import { useEffect, useState } from "react";
import { About, errorText, type AnyDef } from "../../templates/common";
import { Card, Section } from "../../ui/kit";
import { NOT_HERE, onAndroid, useSensors } from "./bridge";

type S = { name: string; vendor: string; type: number; kind: string; range: number; resolution: number; power: number };

const AXES: Record<number, [string[], string]> = {
  1: [["x", "y", "z"], "m/s²"],
  2: [["x", "y", "z"], "µT"],
  4: [["x", "y", "z"], "rad/s"],
  5: [["light"], "lx"],
  6: [["pressure"], "hPa"],
  8: [["distance"], "cm"],
  9: [["x", "y", "z"], "m/s²"],
  10: [["x", "y", "z"], "m/s²"],
  11: [["x", "y", "z", "w"], ""],
  12: [["humidity"], "%"],
  13: [["temperature"], "°C"],
};
const pretty = (k: string) => k.replace(/^android\.sensor\./, "").replace(/_/g, " ");

export default function SensorViewer({ def }: { def: AnyDef }) {
  const [list, setList] = useState<S[] | null>(null);
  const [err, setErr] = useState<string | null>(onAndroid() ? null : NOT_HERE);
  const [pick, setPick] = useState<number | null>(null);
  useEffect(() => {
    if (!onAndroid()) return;
    invoke<{ sensors: S[] }>("plugin:toolkit|sensor_list").then(
      (r) => setList(r.sensors),
      (e: unknown) => setErr(errorText(e)),
    );
  }, []);
  const { r } = useSensors(pick == null ? [] : [pick], 100);
  const live = pick == null ? null : r[pick];
  const [names, unit] = AXES[pick ?? -1] ?? [[], ""];
  return (
    <main className="main screen">
      <About def={def} />
      {err && (
        <p className="err-inline" role="alert">
          {err}
        </p>
      )}
      {live && (
        <Card>
          {live.values.slice(0, 6).map((v, i) => (
            <div key={i} className="opt">
              <span>{names[i] ?? `value ${i + 1}`}</span>
              <span className="num">
                {v.toFixed(3)} {unit}
              </span>
            </div>
          ))}
        </Card>
      )}
      {list && (
        <Section title={`${list.length} sensors`}>
          <ul className="list">
            {list.map((s, i) => (
              <li key={i}>
                <button
                  type="button"
                  className="opt"
                  aria-pressed={pick === s.type}
                  onClick={() => setPick(pick === s.type ? null : s.type)}
                  style={{ width: "100%", textAlign: "left", minHeight: 48 }}
                >
                  <span>
                    <strong>{pretty(s.kind)}</strong>
                    <br />
                    <small className="what">
                      {s.name} · {s.vendor} · range {s.range} · {s.power} mA
                    </small>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </main>
  );
}
