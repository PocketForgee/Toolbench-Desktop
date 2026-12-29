// Cubic Bezier Editor: drag the two handles (or type the numbers, or pick a preset), compare the motion with
// linear, and copy the CSS timing function.
import { useRef, useState } from "react";
import { ActionBar } from "../../shell/frame";
import { About, copyText, type AnyDef } from "../../templates/common";
import { Button, Card, Section } from "../../ui/kit";
import { clampCurve, parseCurve, PRESETS, toCss, type Curve } from "./bezier";

const S = 240; // plot size; y from -0.5 to 1.5 maps over 2 × S
const PX = (x: number) => 30 + x * S;
const PY = (y: number) => 30 + (1.5 - y) * (S / 2) * 1;

export default function CubicBezier({ def }: { def: AnyDef }) {
  const [c, setC] = useState<Curve>([0.25, 0.1, 0.25, 1]);
  const [text, setText] = useState("");
  const [dur, setDur] = useState(1);
  const [play, setPlay] = useState(0);
  const drag = useRef<0 | 1 | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const css = toCss(c);

  const move = (e: React.PointerEvent) => {
    if (drag.current == null || !svg.current) return;
    const r = svg.current.getBoundingClientRect();
    const k = r.width / (S + 60);
    const x = ((e.clientX - r.left) / k - 30) / S;
    const y = 1.5 - ((e.clientY - r.top) / k - 30) / (S / 2);
    const n = [...c] as Curve;
    n[drag.current * 2] = x;
    n[drag.current * 2 + 1] = y;
    setC(clampCurve(n));
  };
  const handle = (i: 0 | 1, color: string) => (
    <circle
      cx={PX(c[i * 2]!)}
      cy={PY(c[i * 2 + 1]!)}
      r={12}
      fill={color}
      stroke="#fff"
      strokeWidth={3}
      style={{ cursor: "grab" }}
      role="slider"
      aria-label={`Handle ${i + 1}`}
      aria-valuetext={`${c[i * 2]}, ${c[i * 2 + 1]}`}
      tabIndex={0}
      onPointerDown={(e) => {
        drag.current = i;
        (e.target as Element).setPointerCapture(e.pointerId);
      }}
      onKeyDown={(e) => {
        const d = { ArrowLeft: [-0.01, 0], ArrowRight: [0.01, 0], ArrowUp: [0, 0.01], ArrowDown: [0, -0.01] }[e.key];
        if (!d) return;
        e.preventDefault();
        const n = [...c] as Curve;
        n[i * 2] = n[i * 2]! + d[0]!;
        n[i * 2 + 1] = n[i * 2 + 1]! + d[1]!;
        setC(clampCurve(n));
      }}
    />
  );
  const path = `M${PX(0)} ${PY(0)}C${PX(c[0])} ${PY(c[1])} ${PX(c[2])} ${PY(c[3])} ${PX(1)} ${PY(1)}`;
  return (
    <>
      <main className="main screen" style={{ paddingBottom: 160 }}>
        <About def={def} />
        <svg
          ref={svg}
          viewBox={`0 0 ${S + 60} ${S + 60}`}
          width="100%"
          style={{ maxWidth: 420, display: "block", margin: "0 auto", touchAction: "none", userSelect: "none" }}
          onPointerMove={move}
          onPointerUp={() => (drag.current = null)}
          onPointerCancel={() => (drag.current = null)}
        >
          <rect x={PX(0)} y={PY(1)} width={S} height={S / 2} fill="var(--color-paper)" stroke="var(--color-line2)" />
          <line x1={PX(0)} y1={PY(0)} x2={PX(1)} y2={PY(1)} stroke="var(--color-line2)" strokeDasharray="4 4" />
          <line x1={PX(0)} y1={PY(0)} x2={PX(c[0])} y2={PY(c[1])} stroke="#c2410c" strokeWidth={2} />
          <line x1={PX(1)} y1={PY(1)} x2={PX(c[2])} y2={PY(c[3])} stroke="#2c5c8f" strokeWidth={2} />
          <path d={path} fill="none" stroke="var(--color-ink)" strokeWidth={3} />
          {handle(0, "#c2410c")}
          {handle(1, "#2c5c8f")}
        </svg>
        <div className="ws-side">
          <Card>
            <div className="opt">
              <code className="mono" style={{ fontSize: 15, wordBreak: "break-all" }}>
                transition-timing-function: {css};
              </code>
            </div>
          </Card>
          <Section title="Compare">
            {[
              ["Your curve", css],
              ["linear", "linear"],
            ].map(([l, f]) => (
              <div key={`${l}${play}`} style={{ marginBottom: 8 }}>
                <span className="what">{l}</span>
                <div style={{ position: "relative", height: 28, background: "var(--color-paper)", borderRadius: 14 }}>
                  <div
                    style={{
                      position: "absolute",
                      top: 2,
                      left: 2,
                      width: 24,
                      height: 24,
                      borderRadius: 12,
                      background: "var(--color-accent)",
                      animation: play ? `utk-slide ${dur}s ${f} forwards` : undefined,
                    }}
                  />
                </div>
              </div>
            ))}
            <style>{"@keyframes utk-slide{from{left:2px}to{left:calc(100% - 26px)}}"}</style>
            <label className="lf">
              <span>Duration: {dur} s</span>
              <input
                type="range"
                min={0.2}
                max={3}
                step={0.1}
                value={dur}
                onChange={(e) => setDur(Number(e.target.value))}
              />
            </label>
          </Section>
          <Section title="Presets">
            <div className="chips">
              {PRESETS.map(([n, p]) => (
                <button key={n} type="button" className="chip" onClick={() => setC(p)}>
                  {n}
                </button>
              ))}
            </div>
            <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
              <input
                className="field mono"
                aria-label="Paste a curve"
                placeholder="cubic-bezier(.17,.67,.83,.67)"
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
              <Button
                disabled={!parseCurve(text)}
                onClick={() => {
                  const p = parseCurve(text);
                  if (p) setC(clampCurve(p));
                }}
              >
                Use
              </Button>
            </div>
          </Section>
        </div>
      </main>
      <ActionBar>
        <Button onClick={() => setPlay(play + 1)}>Play</Button>
        <Button variant="primary" grow onClick={() => void copyText(css)}>
          Copy CSS
        </Button>
      </ActionBar>
    </>
  );
}
