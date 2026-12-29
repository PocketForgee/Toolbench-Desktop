// Sound Level Meter: mic RMS level, shown as approximate dB SPL. Phone mics aren't calibrated, so there's an offset to set.
import { useEffect, useRef, useState } from "react";
import { ActionBar } from "../shell/frame";
import { About, type AnyDef } from "../templates/common";
import { Button, Section, Slider } from "../ui/kit";
import { dbfs } from "./audio/pitch";
import { listen, micError, openMic } from "./mic";

const PLACES: [number, string][] = [
  [30, "Quiet bedroom at night"],
  [45, "Library, quiet office"],
  [60, "Conversation"],
  [70, "Busy traffic, vacuum cleaner"],
  [85, "Heavy traffic: hearing damage after 8 h"],
  [100, "Motorbike, concert: damage after 15 min"],
  [120, "Siren close by: pain"],
];
const describe = (db: number) => [...PLACES].reverse().find(([l]) => db >= l)?.[1] ?? "Very quiet";

export default function SoundMeter({ def }: { def: AnyDef }) {
  const [offset, setOffset] = useState(() => Number(localStorage.getItem("utk.slm.offset")) || 94);
  const [on, setOn] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [now, setNow] = useState<number | null>(null);
  const [stats, setStats] = useState({ min: Infinity, max: -Infinity, sum: 0, n: 0 });
  const [hist, setHist] = useState<number[]>([]);
  const mic = useRef<ReturnType<typeof listen> | null>(null);

  const stop = () => {
    mic.current?.stop();
    mic.current = null;
    setOn(false);
  };
  const start = async () => {
    setErr(null);
    try {
      mic.current = listen(await openMic(), 2048);
      setStats({ min: Infinity, max: -Infinity, sum: 0, n: 0 });
      setHist([]);
      setOn(true);
    } catch (e) {
      setErr(micError(e));
    }
  };
  useEffect(() => {
    if (!on) return;
    // A rolling 0.5 s energy average ("slow"-ish response), sampled 10 times a second.
    let acc: number[] = [];
    const t = setInterval(() => {
      const m = mic.current;
      if (!m) return;
      const d = dbfs(m.read());
      if (!Number.isFinite(d)) return;
      acc = [...acc.slice(-4), 10 ** (d / 10)];
      const db = 10 * Math.log10(acc.reduce((a, b) => a + b, 0) / acc.length) + offset;
      setNow(db);
      setStats((s) => ({ min: Math.min(s.min, db), max: Math.max(s.max, db), sum: s.sum + db, n: s.n + 1 }));
      setHist((h) => [...h.slice(-149), db]);
    }, 100);
    return () => clearInterval(t);
  }, [on, offset]);
  useEffect(() => () => mic.current?.stop(), []);
  useEffect(() => localStorage.setItem("utk.slm.offset", String(offset)), [offset]);

  const fmt = (v: number) => (Number.isFinite(v) ? v.toFixed(0) : "—");
  const w = 300;
  const path = hist
    .map((v, i) => `${i ? "L" : "M"}${(i / 149) * w},${60 - Math.max(0, Math.min(60, (v - 20) / 2))}`)
    .join("");
  return (
    <>
      <main className="main screen">
        <About def={def} />
        <div className="dial" style={{ textAlign: "center", padding: "12px 0" }} role="status" aria-live="off">
          <div className="big num" style={{ fontSize: 64, lineHeight: 1.1 }}>
            {now == null ? "—" : now.toFixed(0)} <span style={{ fontSize: 24 }}>dB</span>
          </div>
          <div className="what">
            {now == null ? (on ? "Listening…" : "Tap Start and allow the microphone.") : describe(now)}
          </div>
          <svg
            viewBox={`0 0 ${w} 60`}
            width="100%"
            style={{ maxWidth: 480, display: "block", margin: "12px auto" }}
            aria-hidden
          >
            <path d={path} fill="none" stroke="currentColor" strokeWidth={1.5} />
          </svg>
          <div className="num">
            Min {fmt(stats.min)} · Average {stats.n ? (stats.sum / stats.n).toFixed(0) : "—"} · Max {fmt(stats.max)} dB
          </div>
        </div>
        <div className="ws-side">
          <Section title="Calibration">
            <p className="what">
              Phone microphones aren't calibrated, so readings are approximate (often ±5 dB) and very loud sounds are
              capped by the mic. To calibrate, set the offset so a known sound (a meter beside the phone) reads the same
              here.
            </p>
            <Slider label="Offset" value={offset} min={60} max={130} format={(v) => `+${v} dB`} onChange={setOffset} />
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
