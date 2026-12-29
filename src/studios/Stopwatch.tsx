// Stopwatch with laps. The run is a start time kept in the app store, so it keeps counting if you leave the tool.
import { PC } from "../ui/motion";
import { useEffect, useState } from "react";
import { db } from "../core/db";
import { ActionBar } from "../shell/frame";
import { About, copyText, type AnyDef } from "../templates/common";
import { Button, Card, Section } from "../ui/kit";

type Saved = { start: number | null; acc: number; laps: number[] };
const KEY = "timer:stopwatch";

/** 1:02.34, or 1:02:03.45 from an hour (hundredths). */
export function watch(ms: number) {
  const c = Math.floor(Math.max(0, ms) / 10);
  const h = Math.floor(c / 360000);
  const m = Math.floor((c % 360000) / 6000);
  const s = Math.floor((c % 6000) / 100);
  const cc = String(c % 100).padStart(2, "0");
  return h
    ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${cc}`
    : `${m}:${String(s).padStart(2, "0")}.${cc}`;
}

export default function Stopwatch({ def }: { def: AnyDef }) {
  const [st, setSt] = useState<Saved>({ start: null, acc: 0, laps: [] });
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    db.setting(KEY).then(
      (v) => v && setSt(JSON.parse(v) as Saved),
      () => {},
    );
  }, []);
  useEffect(() => {
    if (st.start === null) return;
    let raf = 0;
    const loop = () => {
      setNow(Date.now());
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [st.start]);

  const save = (s: Saved) => {
    setSt(s);
    void db.setSetting(KEY, JSON.stringify(s));
  };
  const elapsed = st.acc + (st.start === null ? 0 : now - st.start);
  const running = st.start !== null;
  const splits = st.laps;
  const laps = splits.map((t, i) => t - (splits[i - 1] ?? 0));
  const best = laps.length > 1 ? Math.min(...laps) : -1;
  const worst = laps.length > 1 ? Math.max(...laps) : -1;

  return (
    <>
      <main className="main screen">
        <About def={def} />
        <Card className="result dial">
          <div role="timer" style={{ textAlign: "center", padding: "16px 0" }}>
            <div className="big num">{watch(elapsed)}</div>
            <p className="what">{running ? "Running" : elapsed ? "Stopped" : "Ready"}</p>
          </div>
        </Card>
        <div className="ws-side" data-empty="Laps appear here">
          {laps.length > 0 && (
            <Section
              title={`Laps (${laps.length})`}
              right={
                <button
                  className="lnk"
                  onClick={() =>
                    copyText(laps.map((l, i) => `Lap ${i + 1}\t${watch(l)}\t${watch(splits[i]!)}`).join("\n"))
                  }
                >
                  Copy
                </button>
              }
            >
              <Card className="scrollx">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Lap</th>
                      <th>Time</th>
                      <th>Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {laps
                      .map((l, i) => (
                        <tr key={i}>
                          <td>
                            {i + 1}
                            {l === best ? " · fastest" : l === worst ? " · slowest" : ""}
                          </td>
                          <td className="num">{watch(l)}</td>
                          <td className="num">{watch(splits[i]!)}</td>
                        </tr>
                      ))
                      .reverse()}
                  </tbody>
                </table>
              </Card>
            </Section>
          )}
        </div>
      </main>
      <ActionBar>
        {running ? (
          <Button icon={PC ? "timer" : "flow"} onClick={() => save({ ...st, laps: [...st.laps, elapsed].slice(-999) })}>
            Lap
          </Button>
        ) : (
          <Button icon="x" disabled={!elapsed} onClick={() => save({ start: null, acc: 0, laps: [] })}>
            Reset
          </Button>
        )}
        <Button
          variant="primary"
          grow
          onClick={() => {
            const n = Date.now();
            setNow(n);
            save(running ? { ...st, start: null, acc: st.acc + n - st.start! } : { ...st, start: n });
          }}
        >
          {running ? "Stop" : elapsed ? "Resume" : "Start"}
        </Button>
      </ActionBar>
    </>
  );
}
