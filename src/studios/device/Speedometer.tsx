// GPS Speedometer: speed from GPS fixes (no internet needed), with the trip's distance, top and average speed.
// Location is asked for only when Start is tapped; nothing runs in the background.
import { useState } from "react";
import { ActionBar } from "../../shell/frame";
import { About, type AnyDef } from "../../templates/common";
import { Button, Card, Segmented } from "../../ui/kit";
import { openSettings, useLocation, type Fix } from "./bridge";
import { trip } from "./math";

type Unit = "kmh" | "mph" | "ms";
const K: Record<Unit, [number, string, number, string]> = {
  kmh: [3.6, "km/h", 0.001, "km"],
  mph: [2.236936, "mph", 0.000621371, "mi"],
  ms: [1, "m/s", 1, "m"],
};

export default function Speedometer({ def }: { def: AnyDef }) {
  const [on, setOn] = useState(false);
  const [fixes, setFixes] = useState<Fix[]>([]);
  const [off, setOff] = useState(false);
  const [unit, setUnit] = useState<Unit>(() => (localStorage.getItem("utk.speed.unit") as Unit) || "kmh");
  const error = useLocation(on, (f) => {
    if (f.off) return setOff(true);
    setOff(false);
    setFixes((l) => [...l.slice(-7199), f]);
  });
  const last = fixes.at(-1);
  const t = trip(fixes);
  const [k, u, dk, du] = K[unit];
  const speed = last && last.speed >= 0 ? last.speed * k : null;
  const denied = !!error && /refused|denied/i.test(error);
  return (
    <>
      <main className="main screen" style={{ paddingBottom: 140 }}>
        <About def={def} />
        <Segmented<Unit>
          label="Units"
          value={unit}
          choices={[
            ["kmh", "km/h"],
            ["mph", "mph"],
            ["ms", "m/s"],
          ]}
          onChange={(v) => {
            setUnit(v);
            localStorage.setItem("utk.speed.unit", v);
          }}
        />
        {error && (
          <p className="err-inline" role="alert">
            {error}
          </p>
        )}
        {denied && <Button onClick={() => void openSettings()}>Open settings</Button>}
        {off && <p className="err-inline">Location was turned off. Turn it on to keep measuring.</p>}
        <Card>
          <div style={{ textAlign: "center", padding: 16 }}>
            <div className="num" style={{ fontSize: 88, fontWeight: 700, lineHeight: 1 }} aria-live="off">
              {speed == null ? "—" : speed < 10 ? speed.toFixed(1) : Math.round(speed)}
            </div>
            <div className="what">{on && !last ? "Finding satellites… (go outside if it takes long)" : u}</div>
          </div>
        </Card>
        <Card>
          {[
            ["Distance", `${(t.dist * dk).toFixed(unit === "ms" ? 0 : 2)} ${du}`],
            ["Top speed", `${(t.max * k).toFixed(1)} ${u}`],
            ["Average", `${(t.avg * k).toFixed(1)} ${u}`],
            ["Time", `${Math.floor(t.secs / 60)} min ${Math.round(t.secs % 60)} s`],
            ["GPS accuracy", last && last.accuracy >= 0 ? `± ${Math.round(last.accuracy)} m` : "—"],
          ].map(([a, b]) => (
            <div key={a} className="opt">
              <span>{a}</span>
              <span className="num">{b}</span>
            </div>
          ))}
        </Card>
        <p className="what">Uses GPS only, so it works without internet. Don't look at it while driving.</p>
      </main>
      <ActionBar>
        <Button disabled={!fixes.length} onClick={() => setFixes([])}>
          Reset trip
        </Button>
        <Button variant="primary" grow onClick={() => setOn(!on)}>
          {on ? "Stop" : "Start"}
        </Button>
      </ActionBar>
    </>
  );
}
