// Compass: the rotation vector's azimuth, drawn as a dial that turns so north stays north.
import { About, type AnyDef } from "../../templates/common";
import { Card } from "../../ui/kit";
import { T, useSensors } from "./bridge";
import { cardinal, heading } from "./math";

export default function Compass({ def }: { def: AnyDef }) {
  const { r, error } = useSensors([T.rotation, T.magnet], 33);
  const az = r[T.rotation]?.angles?.[0];
  const h = az == null ? null : heading(az);
  const weak = (r[T.magnet]?.accuracy ?? 3) < 2;
  return (
    <main className="main screen">
      <About def={def} />
      {error ? (
        <p className="err-inline" role="alert">
          {error}
        </p>
      ) : (
        <>
          <svg
            viewBox="-110 -110 220 220"
            width="100%"
            style={{ maxWidth: 360, display: "block", margin: "8px auto" }}
            role="img"
            aria-label={h == null ? "Waiting for the sensor" : `Heading ${Math.round(h)} degrees ${cardinal(h)}`}
          >
            <polygon points="0,-104 -7,-90 7,-90" fill="var(--color-bad)" />
            <g transform={`rotate(${-(h ?? 0)})`}>
              <circle r="92" fill="var(--color-paper)" stroke="var(--color-line2)" strokeWidth="2" />
              {Array.from({ length: 72 }, (_, i) => (
                <line
                  key={i}
                  x1="0"
                  y1={-92}
                  x2="0"
                  y2={i % 6 ? -86 : -80}
                  stroke="var(--color-ink)"
                  strokeWidth={i % 18 ? 1 : 2}
                  transform={`rotate(${i * 5})`}
                />
              ))}
              {["N", "E", "S", "W"].map((p, i) => (
                <text
                  key={p}
                  x="0"
                  y="-62"
                  textAnchor="middle"
                  fontSize="16"
                  fontWeight="700"
                  fill={p === "N" ? "var(--color-bad)" : "var(--color-ink)"}
                  transform={`rotate(${i * 90})`}
                >
                  {p}
                </text>
              ))}
            </g>
          </svg>
          <Card>
            <div className="opt" style={{ justifyContent: "center", gap: 12 }}>
              <span className="num" style={{ fontSize: 44, fontWeight: 700 }}>
                {h == null ? "—" : `${Math.round(h)}°`}
              </span>
              <span style={{ fontSize: 28 }}>{h == null ? "" : cardinal(h)}</span>
            </div>
          </Card>
          <p className="what">
            {weak
              ? "The compass needs calibrating: move the phone in a figure 8 a few times, away from metal and magnets."
              : "Hold the phone flat. The heading is to magnetic north, which can differ from true north by a few degrees."}
          </p>
        </>
      )}
    </main>
  );
}
