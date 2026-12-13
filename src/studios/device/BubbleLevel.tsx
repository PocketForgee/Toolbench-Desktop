// Bubble Level: gravity in the phone's axes. Lying flat it shows a round bubble; on an edge, a line and its angle.
// "Set zero" stores the current tilt as the offset, for a phone whose back isn't flat (a camera bump).
import { useState } from "react";
import { ActionBar } from "../../shell/frame";
import { About, type AnyDef } from "../../templates/common";
import { Button, Card } from "../../ui/kit";
import { T, useSensors } from "./bridge";
import { tilt } from "./math";

const KEY = "utk.level.zero";
type Zero = { x: number; y: number; edge: number };
const load = (): Zero => {
  try {
    return { x: 0, y: 0, edge: 0, ...(JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Zero>) };
  } catch {
    return { x: 0, y: 0, edge: 0 };
  }
};
const f1 = (v: number) => (Math.abs(v) < 0.05 ? "0.0" : v.toFixed(1));

export default function BubbleLevel({ def }: { def: AnyDef }) {
  const { r, error } = useSensors([T.gravity, T.accel], 33);
  const [zero, setZero] = useState(load);
  const g = r[T.gravity]?.values ?? r[T.accel]?.values;
  const t = g ? tilt(g) : null;
  const x = t ? t.x - zero.x : 0;
  const y = t ? t.y - zero.y : 0;
  const edge = t ? t.edge - zero.edge : 0;
  const level = t ? (t.flat ? Math.hypot(x, y) < 0.5 : Math.abs(edge) < 0.5) : false;
  const ok = level ? "var(--color-good, #15803d)" : "var(--color-ink)";
  return (
    <>
      <main className="main screen" style={{ paddingBottom: 140 }}>
        <About def={def} />
        {error ? (
          <p className="err-inline" role="alert">
            {error}
          </p>
        ) : !t ? (
          <p className="what">Waiting for the sensor…</p>
        ) : t.flat ? (
          <svg
            viewBox="-110 -110 220 220"
            width="100%"
            style={{ maxWidth: 360, display: "block", margin: "0 auto" }}
            role="img"
            aria-label={`Tilt ${f1(x)} by ${f1(y)} degrees`}
          >
            <circle r="100" fill="var(--color-paper)" stroke="var(--color-line2)" strokeWidth="2" />
            <circle r="14" fill="none" stroke="var(--color-line2)" strokeWidth="2" />
            <line x1="-100" y1="0" x2="100" y2="0" stroke="var(--color-line2)" />
            <line x1="0" y1="-100" x2="0" y2="100" stroke="var(--color-line2)" />
            <circle
              cx={Math.max(-86, Math.min(86, x * 8))}
              cy={Math.max(-86, Math.min(86, -y * 8))}
              r="12"
              fill={level ? "#15803d" : "#4a6f96"}
              opacity="0.85"
            />
          </svg>
        ) : (
          <svg
            viewBox="-150 -60 300 120"
            width="100%"
            style={{ maxWidth: 420, display: "block", margin: "0 auto" }}
            role="img"
            aria-label={`Edge angle ${f1(edge)} degrees`}
          >
            <line x1="-140" y1="0" x2="140" y2="0" stroke="var(--color-line2)" strokeDasharray="4 4" />
            <line x1="-140" y1="0" x2="140" y2="0" stroke={ok} strokeWidth="4" transform={`rotate(${edge})`} />
          </svg>
        )}
        {t && !error && (
          <Card>
            <div className="opt" style={{ justifyContent: "center" }}>
              <span className="num" style={{ fontSize: 40, fontWeight: 700, color: ok }}>
                {t.flat ? `${f1(x)}° · ${f1(y)}°` : `${f1(edge)}°`}
              </span>
            </div>
          </Card>
        )}
        <p className="what">Lay the phone on a surface, or stand it on its long edge. Green means level within 0.5°.</p>
      </main>
      <ActionBar>
        <Button
          onClick={() => {
            const z = { x: 0, y: 0, edge: 0 };
            localStorage.setItem(KEY, JSON.stringify(z));
            setZero(z);
          }}
        >
          Reset zero
        </Button>
        <Button
          variant="primary"
          grow
          disabled={!t}
          onClick={() => {
            if (!t) return;
            const z = t.flat ? { ...zero, x: t.x, y: t.y } : { ...zero, edge: t.edge };
            localStorage.setItem(KEY, JSON.stringify(z));
            setZero(z);
          }}
        >
          Set zero here
        </Button>
      </ActionBar>
    </>
  );
}
