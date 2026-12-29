// Guitar & Chromatic Tuner: the mic through YIN pitch detection, about 20 times a second, all on the device.
import { useEffect, useRef, useState } from "react";
import { ActionBar } from "../shell/frame";
import { About, type AnyDef } from "../templates/common";
import { Button, Section, Segmented, Slider } from "../ui/kit";
import { dbfs, midiHz, noteOf, yin } from "./audio/pitch";
import { listen, micError, openMic } from "./mic";

type Mode = "chromatic" | "guitar" | "ukulele" | "bass";
const STRINGS: Record<Exclude<Mode, "chromatic">, [string, number][]> = {
  guitar: [
    ["E2", 40],
    ["A2", 45],
    ["D3", 50],
    ["G3", 55],
    ["B3", 59],
    ["E4", 64],
  ],
  ukulele: [
    ["G4", 67],
    ["C4", 60],
    ["E4", 64],
    ["A4", 69],
  ],
  bass: [
    ["E1", 28],
    ["A1", 33],
    ["D2", 38],
    ["G2", 43],
  ],
};

export default function Tuner({ def }: { def: AnyDef }) {
  const [mode, setMode] = useState<Mode>("guitar");
  const [a4, setA4] = useState(440);
  const [on, setOn] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [hz, setHz] = useState<number | null>(null);
  const mic = useRef<ReturnType<typeof listen> | null>(null);
  const smooth = useRef<number[]>([]);

  const stop = () => {
    mic.current?.stop();
    mic.current = null;
    setOn(false);
    setHz(null);
  };
  const start = async () => {
    setErr(null);
    try {
      mic.current = listen(await openMic(), 4096);
      setOn(true);
    } catch (e) {
      setErr(micError(e));
    }
  };
  useEffect(() => {
    if (!on) return;
    const t = setInterval(() => {
      const m = mic.current;
      if (!m) return;
      const buf = m.read();
      // Ignore room noise: below about −50 dBFS there's no note to tune.
      const f = dbfs(buf) > -50 ? yin(buf, m.rate, 0.12, mode === "bass" ? 30 : 60, 1400) : null;
      if (f == null) {
        smooth.current = [];
        setHz(null);
        return;
      }
      // The median of the last 5 readings steadies the needle without lagging much.
      const s = [...smooth.current.slice(-4), f];
      smooth.current = s;
      setHz([...s].sort((a, b) => a - b)[Math.floor(s.length / 2)]!);
    }, 50);
    return () => clearInterval(t);
  }, [on, mode]);
  useEffect(() => () => mic.current?.stop(), []);

  let label = "—";
  let cents = 0;
  let target: number | null = null;
  if (hz) {
    if (mode === "chromatic") {
      const n = noteOf(hz, a4);
      label = `${n.name}${n.octave}`;
      cents = n.cents;
      target = n.target;
    } else {
      const [name, midi] = STRINGS[mode].reduce((best, s) =>
        Math.abs(Math.log2(hz / midiHz(s[1], a4))) < Math.abs(Math.log2(hz / midiHz(best[1], a4))) ? s : best,
      );
      label = name;
      target = midiHz(midi, a4);
      cents = Math.max(-99, Math.min(99, Math.round(1200 * Math.log2(hz / target))));
    }
  }
  const inTune = hz != null && Math.abs(cents) <= 5;
  const advice =
    hz == null
      ? on
        ? "Play one string, let it ring."
        : "Tap Start and allow the microphone."
      : inTune
        ? "In tune"
        : cents < 0
          ? "Too low: tighten"
          : "Too high: loosen";

  return (
    <>
      <main className="main screen">
        <About def={def} />
        <div className="dial" style={{ textAlign: "center", padding: "16px 0" }} role="status" aria-live="polite">
          <div className="big num" style={{ fontSize: 64, lineHeight: 1.1 }}>
            {label}
          </div>
          <div className="what num">
            {hz ? `${hz.toFixed(1)} Hz${target ? ` · target ${target.toFixed(1)} Hz` : ""}` : " "}
          </div>
          <svg
            viewBox="-110 -10 220 40"
            width="100%"
            style={{ maxWidth: 420, margin: "12px auto", display: "block" }}
            aria-hidden
          >
            {[-50, -25, 0, 25, 50].map((c) => (
              <g key={c}>
                <line
                  x1={c * 2}
                  x2={c * 2}
                  y1={0}
                  y2={c ? 8 : 14}
                  stroke="currentColor"
                  strokeWidth={c ? 1 : 2}
                  opacity={0.5}
                />
                <text x={c * 2} y={26} fontSize={7} textAnchor="middle" fill="currentColor" opacity={0.6}>
                  {c > 0 ? `+${c}` : c}
                </text>
              </g>
            ))}
            {hz != null && (
              <circle
                cx={Math.max(-50, Math.min(50, cents)) * 2}
                cy={6}
                r={6}
                fill={inTune ? "var(--color-ok)" : "var(--color-bad)"}
              />
            )}
          </svg>
          <strong>{advice}</strong>
          {hz != null && <div className="what num">{cents > 0 ? `+${cents}` : cents} cents</div>}
        </div>
        <div className="ws-side">
          <Section title="Instrument">
            <Segmented<Mode>
              label="Tune for"
              value={mode}
              choices={[
                ["guitar", "Guitar"],
                ["bass", "Bass"],
                ["ukulele", "Ukulele"],
                ["chromatic", "Any note"],
              ]}
              onChange={setMode}
            />
            {mode !== "chromatic" && <p className="what">Strings: {STRINGS[mode].map((s) => s[0]).join(" · ")}</p>}
            <Slider label="Reference A4" value={a4} min={415} max={466} format={(v) => `${v} Hz`} onChange={setA4} />
          </Section>
        </div>
        {err && (
          <p className="err-inline" role="alert">
            {err}
          </p>
        )}
      </main>
      <ActionBar note="Sound stays on this device.">
        <Button variant="primary" grow onClick={on ? stop : () => void start()}>
          {on ? "Stop" : "Start"}
        </Button>
      </ActionBar>
    </>
  );
}
