// Reaction time: wait for green, tap. Five tries, then the average and best. Timing from performance.now().
import { useEffect, useRef, useState } from "react";
import { db } from "../core/db";
import { About, type AnyDef } from "../templates/common";
import { Card } from "../ui/kit";

type State = "idle" | "wait" | "go" | "early" | "shown";
const TRIES = 5;
const KEY = "reaction:best";

export default function ReactionTest({ def }: { def: AnyDef }) {
  const [state, setState] = useState<State>("idle");
  const [times, setTimes] = useState<number[]>([]);
  const [best, setBest] = useState<number | null>(null);
  const t0 = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    db.setting(KEY).then(
      (v) => v && setBest(Number(v)),
      () => {},
    );
    return () => clearTimeout(timer.current);
  }, []);

  const arm = () => {
    setState("wait");
    timer.current = setTimeout(
      () => {
        t0.current = performance.now();
        setState("go");
      },
      1500 + Math.random() * 3000,
    );
  };
  const tap = () => {
    if (state === "wait") {
      clearTimeout(timer.current);
      setState("early");
      return;
    }
    if (state === "go") {
      const ms = Math.round(performance.now() - t0.current);
      const next = [...times, ms];
      setTimes(next);
      setState("shown");
      if (next.length === TRIES) {
        const avg = Math.round(next.reduce((a, b) => a + b, 0) / TRIES);
        if (best === null || avg < best) {
          setBest(avg);
          void db.setSetting(KEY, String(avg));
        }
      }
      return;
    }
    if (times.length >= TRIES) setTimes([]);
    arm();
  };

  const done = times.length === TRIES;
  const avg = times.length ? Math.round(times.reduce((a, b) => a + b, 0) / times.length) : 0;
  const bg =
    state === "go"
      ? "var(--p-sage)"
      : state === "wait"
        ? "var(--p-rose)"
        : state === "early"
          ? "var(--p-amber)"
          : "var(--p-blue)";
  const text =
    state === "idle"
      ? "Tap to start. Wait for green, then tap as fast as you can."
      : state === "wait"
        ? "Wait for green…"
        : state === "go"
          ? "Tap!"
          : state === "early"
            ? "Too soon. Tap to try again."
            : done
              ? `Average ${avg} ms. Tap to go again.`
              : `${times[times.length - 1]} ms. Tap for try ${times.length + 1} of ${TRIES}.`;

  return (
    <main className="main screen" style={{ paddingBottom: 120 }}>
      <About def={def} />
      <button
        className="card"
        onPointerDown={tap}
        onKeyDown={(e) => {
          if (e.key !== " " && e.key !== "Enter") return;
          e.preventDefault();
          tap();
        }}
        aria-live="assertive"
        style={{
          width: "100%",
          minHeight: 280,
          background: bg,
          color: "var(--on-pastel)",
          border: "2px solid var(--outline)",
          fontSize: 22,
          fontWeight: 700,
          padding: 24,
          touchAction: "manipulation",
          userSelect: "none",
        }}
      >
        {text}
      </button>
      <Card className="result">
        <div className="kv" style={{ padding: "10px 0" }}>
          <span>Tries</span>
          <span className="num">{times.length ? times.join(" · ") + " ms" : "–"}</span>
        </div>
        <div className="kv" style={{ padding: "10px 0" }}>
          <span>Average</span>
          <span className="num">{times.length ? `${avg} ms` : "–"}</span>
        </div>
        <div className="kv" style={{ padding: "10px 0" }}>
          <span>Your best average</span>
          <span className="num">{best ? `${best} ms` : "–"}</span>
        </div>
        <p className="what" style={{ marginTop: 12 }}>
          Most people average 200–300 ms on a screen; touch and display delay add 20–80 ms. This is an estimate, not
          medical advice.
        </p>
      </Card>
    </main>
  );
}
