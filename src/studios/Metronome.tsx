// Metronome: clicks scheduled ahead on the audio clock (not timers), so the beat stays steady when the screen is busy.
import { useEffect, useRef, useState } from "react";
import { ActionBar } from "../shell/frame";
import { About, type AnyDef } from "../templates/common";
import { Button, Section, Segmented, Slider } from "../ui/kit";
import { audio, tapBpm } from "./audio/dsp";

const SUBS: [number, string][] = [
  [1, "Beats"],
  [2, "Eighths"],
  [3, "Triplets"],
  [4, "Sixteenths"],
];
const TEMPO: [number, string][] = [
  [40, "Grave"],
  [60, "Largo"],
  [76, "Adagio"],
  [108, "Andante"],
  [120, "Moderato"],
  [156, "Allegro"],
  [176, "Vivace"],
  [200, "Presto"],
  [Infinity, "Prestissimo"],
];
const tempoName = (b: number) => TEMPO.find(([max]) => b < max)![1];

export default function Metronome({ def }: { def: AnyDef }) {
  const [bpm, setBpm] = useState(100);
  const [beats, setBeats] = useState(4);
  const [sub, setSub] = useState(1);
  const [accent, setAccent] = useState(true);
  const [vol, setVol] = useState(70);
  const [on, setOn] = useState(false);
  const [beat, setBeat] = useState(-1);
  const taps = useRef<number[]>([]);
  const cfg = useRef({ bpm, beats, sub, accent, vol });
  // The scheduler reads the latest settings without restarting, so a tempo change lands on the next click.
  useEffect(() => {
    cfg.current = { bpm, beats, sub, accent, vol };
  }, [bpm, beats, sub, accent, vol]);

  useEffect(() => {
    if (!on) return;
    const ctx = audio();
    let next = ctx.currentTime + 0.05;
    let tick = 0;
    const shown: [number, number][] = [];
    const click = (t: number, level: 0 | 1 | 2) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.frequency.value = level === 2 ? 1600 : level === 1 ? 1000 : 700;
      const v = (cfg.current.vol / 100) * (level === 0 ? 0.5 : 1);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v), t + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
      osc.connect(g).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.05);
    };
    const id = window.setInterval(() => {
      const c = cfg.current;
      while (next < ctx.currentTime + 0.12) {
        const inBeat = tick % c.sub;
        const b = Math.floor(tick / c.sub) % c.beats;
        click(next, inBeat ? 0 : b === 0 && c.accent ? 2 : 1);
        if (!inBeat) shown.push([next, b]);
        next += 60 / c.bpm / c.sub;
        tick++;
      }
    }, 25);
    let raf = 0;
    const draw = () => {
      while (shown.length && shown[0]![0] <= ctx.currentTime) setBeat(shown.shift()![1]);
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => {
      clearInterval(id);
      cancelAnimationFrame(raf);
      setBeat(-1);
    };
  }, [on]);

  const tap = () => {
    const t = performance.now();
    taps.current = [...taps.current.filter((x) => t - x < 4000), t];
    const b = tapBpm(taps.current);
    if (b) setBpm(Math.min(300, Math.max(30, b)));
  };

  return (
    <>
      <main className="main screen">
        <About def={def} />
        <div className="dial">
          <div style={{ textAlign: "center", padding: "8px 0" }}>
            <div className="big num">{bpm}</div>
            <p className="what">BPM · {tempoName(bpm)}</p>
            <div style={{ display: "flex", justifyContent: "center", gap: 10, marginTop: 12 }} aria-hidden="true">
              {Array.from({ length: beats }, (_, i) => (
                <span
                  key={i}
                  style={{
                    width: 18,
                    height: 18,
                    borderRadius: 9,
                    border: "2px solid var(--ink, #2b2838)",
                    background: beat === i ? (i === 0 && accent ? "var(--ink, #2b2838)" : "#9cc5a1") : "transparent",
                  }}
                />
              ))}
            </div>
          </div>
          <Slider label="Tempo" value={bpm} min={30} max={300} ends={["30", "300"]} onChange={setBpm} />
          <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
            <Button onClick={() => setBpm((b) => Math.max(30, b - 1))}>−1</Button>
            <Button onClick={() => setBpm((b) => Math.min(300, b + 1))}>+1</Button>
            <Button onClick={tap}>Tap tempo</Button>
          </div>
        </div>
        <div className="ws-side">
          <Section title="Bar">
            <Slider label="Beats in a bar" value={beats} min={1} max={12} onChange={setBeats} />
            <Segmented<number> label="Clicks" value={sub} choices={SUBS} onChange={setSub} />
            <Segmented<number>
              label="Accent"
              value={accent ? 1 : 0}
              choices={[
                [1, "Accent beat 1"],
                [0, "All the same"],
              ]}
              onChange={(v) => setAccent(v === 1)}
            />
            <Slider label="Volume" value={vol} min={5} max={100} format={(v) => `${v}%`} onChange={setVol} />
          </Section>
        </div>
      </main>
      <ActionBar>
        <Button variant="primary" grow onClick={() => setOn((x) => !x)}>
          {on ? "Stop" : "Start"}
        </Button>
      </ActionBar>
    </>
  );
}
