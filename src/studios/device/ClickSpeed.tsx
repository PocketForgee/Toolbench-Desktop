// Click Speed Test: as many taps or clicks as you can in 1, 5, 10 or 30 seconds; the clock starts on the first.
// The best score for each length is kept on this device.
import { useEffect, useRef, useState } from "react";
import { db } from "../../core/db";
import { About, type AnyDef } from "../../templates/common";
import { Card, Segmented } from "../../ui/kit";
import { cps } from "./math";

const LENGTHS: [string, string][] = [
  ["1", "1 s"],
  ["5", "5 s"],
  ["10", "10 s"],
  ["30", "30 s"],
];

export default function ClickSpeed({ def }: { def: AnyDef }) {
  const [secs, setSecs] = useState("5");
  const [clicks, setClicks] = useState(0);
  const [phase, setPhase] = useState<"ready" | "run" | "done">("ready");
  const [now, setNow] = useState(0);
  const [best, setBest] = useState<Record<string, number>>({});
  const t0 = useRef(0);
  const count = useRef(0);
  const ms = Number(secs) * 1000;

  useEffect(() => {
    db.setting("cps:best").then(
      (v) => v && setBest(JSON.parse(v) as Record<string, number>),
      () => {},
    );
  }, []);
  useEffect(() => {
    if (phase !== "run") return;
    const id = setInterval(() => {
      const t = performance.now() - t0.current;
      setNow(t);
      if (t < ms) return;
      setPhase("done");
      const score = Math.round(cps(count.current, ms) * 100) / 100;
      setBest((b) => {
        if ((b[secs] ?? 0) >= score) return b;
        const n = { ...b, [secs]: score };
        void db.setSetting("cps:best", JSON.stringify(n));
        return n;
      });
    }, 50);
    return () => clearInterval(id);
  }, [phase, ms, secs]);

  const tap = () => {
    if (phase === "done") return;
    if (phase === "ready") {
      t0.current = performance.now();
      count.current = 1;
      setNow(0);
      setPhase("run");
      setClicks(1);
      return;
    }
    // A tap after the time is up, before the timer has noticed, doesn't count.
    if (performance.now() - t0.current >= ms) return;
    count.current++;
    setClicks(count.current);
  };
  const left = Math.max(0, ms - now);
  return (
    <main className="main screen">
      <About def={def} />
      <Segmented
        label="Length"
        value={secs}
        choices={LENGTHS}
        onChange={(v) => {
          setSecs(v);
          setPhase("ready");
          setClicks(0);
        }}
      />
      <button
        type="button"
        onPointerDown={(e) => {
          e.preventDefault();
          tap();
        }}
        style={{
          display: "block",
          width: "100%",
          height: "40vh",
          margin: "12px 0",
          borderRadius: 16,
          border: "2px dashed var(--color-line2)",
          background: phase === "run" ? "var(--color-paper)" : "transparent",
          fontSize: 24,
          fontWeight: 600,
          touchAction: "manipulation",
          userSelect: "none",
          color: "var(--color-ink)",
        }}
      >
        {phase === "ready"
          ? "Tap here to start"
          : phase === "run"
            ? `${clicks}`
            : `${cps(clicks, ms).toFixed(2)} clicks a second`}
      </button>
      <Card>
        {[
          ["Time left", `${(left / 1000).toFixed(1)} s`],
          ["Clicks", String(clicks)],
          ["Best for this length", best[secs] ? `${best[secs]} a second` : "—"],
        ].map(([a, b]) => (
          <div key={a} className="opt">
            <span>{a}</span>
            <span className="num">{b}</span>
          </div>
        ))}
      </Card>
      {phase === "done" && (
        <button
          type="button"
          className="chip"
          onClick={() => {
            setPhase("ready");
            setClicks(0);
          }}
        >
          Try again
        </button>
      )}
    </main>
  );
}
