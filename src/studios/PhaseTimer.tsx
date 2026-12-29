// One screen for the phase timers (breathing, eye rest, fasting, intervals, pomodoro, countdown).
// The run is a start time kept in the app store, so it survives leaving the tool or closing the app.
import { useEffect, useRef, useState } from "react";
import { db } from "../core/db";
import { ActionBar } from "../shell/frame";
import { About, Options, type AnyDef } from "../templates/common";
import { Button, Card, Progress, Section } from "../ui/kit";
import { at, clock, SPECS, type Kind } from "./timer/plans";

type Run = { start: number | null; pausedAt: number | null; paused: number };
type Saved = { opts: Record<string, unknown>; run: Run };
const IDLE: Run = { start: null, pausedAt: null, paused: 0 };
const TINT: Record<Kind, string> = {
  in: "var(--p-blue)",
  hold: "var(--p-lavender)",
  out: "var(--p-sage)",
  work: "var(--p-peach)",
  rest: "var(--p-sage)",
  fast: "var(--p-amber)",
  eat: "var(--p-sage)",
  plain: "var(--p-blue)",
};
const still = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const hhmm = (t: number) => new Date(t).toTimeString().slice(0, 5);

let audio: AudioContext | null = null;
function cue(high: boolean) {
  navigator.vibrate?.(high ? [120, 60, 120] : 200);
  if (!audio) return;
  const o = audio.createOscillator();
  const g = audio.createGain();
  o.frequency.value = high ? 1046.5 : 784;
  g.gain.setValueAtTime(0.0001, audio.currentTime);
  g.gain.exponentialRampToValueAtTime(0.3, audio.currentTime + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + 0.35);
  o.connect(g).connect(audio.destination);
  o.start();
  o.stop(audio.currentTime + 0.4);
}

export default function PhaseTimer({ def }: { def: AnyDef }) {
  const spec = SPECS[def.id]!;
  const key = `timer:${def.id}`;
  const [opts, setOpts] = useState<Record<string, unknown>>(spec.defaults);
  const [run, setRun] = useState<Run>(IDLE);
  const [now, setNow] = useState(() => Date.now());
  const [loaded, setLoaded] = useState(false);
  const last = useRef("");
  const lock = useRef<{ release(): Promise<void> } | null>(null);

  useEffect(() => {
    db.setting(key).then(
      (v) => {
        try {
          const s = v ? (JSON.parse(v) as Saved) : null;
          if (s) {
            setOpts({ ...spec.defaults, ...s.opts });
            setRun(s.run);
          }
        } finally {
          setLoaded(true);
        }
      },
      () => setLoaded(true),
    );
  }, [key, spec]);

  const save = (o: Record<string, unknown>, r: Run) => {
    setOpts(o);
    setRun(r);
    void db.setSetting(key, JSON.stringify({ opts: o, run: r } satisfies Saved));
  };

  const running = run.start !== null && run.pausedAt === null;
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    navigator.wakeLock?.request("screen").then(
      (l) => (lock.current = l),
      () => {},
    );
    return () => {
      clearInterval(id);
      void lock.current?.release().catch(() => {});
      lock.current = null;
    };
  }, [running]);

  const plan = spec.plan(opts);
  const t = run.start === null ? 0 : ((run.pausedAt ?? now) - run.start - run.paused) / 1000;
  const pos = at(plan, Math.max(0, t));
  const mark = pos.done ? "done" : `${pos.round}:${pos.index}`;
  useEffect(() => {
    if (run.start === null) {
      last.current = "";
      return;
    }
    if (last.current && last.current !== mark && run.pausedAt === null) cue(mark === "done" || mark.endsWith(":0"));
    last.current = mark;
  }, [mark, run.start, run.pausedAt]);

  const start = () => {
    audio ??= typeof AudioContext === "function" ? new AudioContext() : null;
    void audio?.resume();
    const n = Date.now();
    setNow(n);
    if (run.start !== null && run.pausedAt !== null && !pos.done)
      save(opts, { ...run, pausedAt: null, paused: run.paused + n - run.pausedAt });
    else save(opts, { start: n, pausedAt: null, paused: 0 });
  };
  const pause = () => save(opts, { ...run, pausedAt: Date.now() });
  const reset = () => save(opts, IDLE);

  const idle = run.start === null;
  const phase = pos.done ? null : pos.phase;
  const frac = pos.done ? 1 : phase!.secs ? pos.inPhase / phase!.secs : 0;
  const scale =
    !phase || still
      ? 1
      : phase.kind === "in"
        ? 0.6 + 0.4 * frac
        : phase.kind === "out"
          ? 1 - 0.4 * frac
          : phase.kind === "hold"
            ? !pos.done && pos.index === 1
              ? 1
              : 0.6
            : 1;
  const rounds = Number.isFinite(plan.rounds) ? ` of ${plan.rounds}` : "";

  return (
    <>
      <main className="main screen">
        <About def={def} />
        <Card className="result dial">
          <div role="timer" aria-live="off" style={{ textAlign: "center", padding: "12px 0" }}>
            {spec.big === "circle" && (
              <div
                aria-hidden
                style={{
                  width: 180,
                  height: 180,
                  margin: "8px auto 20px",
                  borderRadius: "50%",
                  border: "2px solid var(--outline)",
                  background: phase ? TINT[phase.kind] : "var(--p-blue)",
                  transform: `scale(${scale})`,
                  transition: still ? "none" : "transform 250ms linear, background-color 300ms var(--ease)",
                }}
              />
            )}
            <div className="big num">{idle ? clock(plan.phases[0]!.secs) : pos.done ? "Done" : clock(pos.left)}</div>
            <p className="what" aria-live="polite">
              {idle
                ? "Ready"
                : pos.done
                  ? "Finished"
                  : `${phase!.label}${pos.warm ? "" : ` · round ${pos.round}${rounds}`}`}
              {run.pausedAt !== null && !pos.done ? " · paused" : ""}
            </p>
            {!idle && !pos.done && (
              <>
                <Progress value={frac} />
                <p className="what" style={{ marginTop: 8 }}>
                  {phase!.kind === "fast" || phase!.kind === "eat"
                    ? `${phase!.label} ends at ${hhmm(now + pos.left * 1000)} · started ${hhmm(run.start! + run.paused)}`
                    : `This phase ends at ${hhmm(now + pos.left * 1000)}`}
                </p>
              </>
            )}
          </div>
        </Card>
        <div className="ws-side">
          <Section title="Settings">
            <Options fields={spec.fields} value={opts} onChange={(o) => save(o, run)} locked={!idle && !pos.done} />
            {!idle && !pos.done && <p className="what">Reset to change the settings.</p>}
          </Section>
          <p className="what">Sounds and vibration play while the app is open; keep the screen on for cues.</p>
        </div>
      </main>
      <ActionBar>
        <Button icon="x" disabled={idle} onClick={reset}>
          Reset
        </Button>
        {running && !pos.done ? (
          <Button variant="primary" grow onClick={pause}>
            Pause
          </Button>
        ) : (
          <Button variant="primary" grow disabled={!loaded} onClick={start}>
            {pos.done ? "Again" : idle ? "Start" : "Resume"}
          </Button>
        )}
      </ActionBar>
    </>
  );
}
