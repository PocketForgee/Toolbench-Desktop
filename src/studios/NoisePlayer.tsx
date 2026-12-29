// White / Pink / Brown Noise: a seamless 20-second loop, volume, and a sleep timer that fades out.
import { SoundWave } from "../ui/pcStart";
import { PC } from "../ui/motion";
import { useEffect, useRef, useState } from "react";
import { ActionBar } from "../shell/frame";
import { About, type AnyDef } from "../templates/common";
import { Button, Section, Segmented, Slider } from "../ui/kit";
import { audio, noiseSamples, type Noise } from "./audio/dsp";

const KINDS: [Noise, string][] = [
  ["white", "White"],
  ["pink", "Pink"],
  ["brown", "Brown"],
];
const ABOUT: Record<Noise, string> = {
  white: "Every frequency at equal power: a bright hiss that masks speech and sudden sounds.",
  pink: "Power falls with pitch: softer, like steady rain. A common choice for sleep and focus.",
  brown: "Deeper still: a low rumble like a waterfall or distant thunder.",
};
const TIMERS: [number, string][] = [
  [0, "Off"],
  [15, "15 min"],
  [30, "30 min"],
  [60, "1 h"],
  [90, "1.5 h"],
];

export default function NoisePlayer({ def }: { def: AnyDef }) {
  const [kind, setKind] = useState<Noise>("pink");
  const [vol, setVol] = useState(40);
  const [timer, setTimer] = useState(0);
  const [endsAt, setEndsAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const node = useRef<{ src: AudioBufferSourceNode; gain: GainNode } | null>(null);

  const stop = (fade = 0.05) => {
    const n = node.current;
    if (n) {
      const t = n.gain.context.currentTime;
      n.gain.gain.cancelScheduledValues(t);
      n.gain.gain.setValueAtTime(n.gain.gain.value, t);
      n.gain.gain.linearRampToValueAtTime(0, t + fade);
      n.src.stop(t + fade + 0.05);
    }
    node.current = null;
    setEndsAt(null);
  };
  const start = (k = kind) => {
    stop();
    const ctx = audio();
    const len = ctx.sampleRate * 20;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    buf.copyToChannel(noiseSamples(k, len), 0);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(vol / 100, ctx.currentTime + 1);
    src.connect(gain).connect(ctx.destination);
    src.start();
    node.current = { src, gain };
    setEndsAt(timer ? Date.now() + timer * 60000 : Infinity);
  };
  useEffect(() => () => node.current?.src.stop(), []);
  useEffect(() => {
    const n = node.current;
    if (n) n.gain.gain.setTargetAtTime(vol / 100, n.gain.context.currentTime, 0.05);
  }, [vol]);
  // Sleep timer: tick each second; in the last 10 seconds fade to silence, then stop.
  useEffect(() => {
    if (endsAt === null || endsAt === Infinity) return;
    const id = window.setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (t >= endsAt - 10000) {
        clearInterval(id);
        stop(10);
      }
    }, 1000);
    return () => clearInterval(id);
  }, [endsAt]);

  const playing = endsAt !== null;
  const left = endsAt && endsAt !== Infinity ? Math.max(0, Math.ceil((endsAt - now) / 60000)) : null;
  return (
    <>
      <main className="main screen">
        <About def={def} />
        <div className="dial">
          {PC && <SoundWave shape={kind} hz={0} />}
          <Segmented<Noise>
            label="Noise"
            value={kind}
            choices={KINDS}
            onChange={(k) => {
              setKind(k);
              if (playing) start(k);
            }}
          />
          <p className="what">{ABOUT[kind]}</p>
          <Slider label="Volume" value={vol} min={1} max={100} format={(v) => `${v}%`} onChange={setVol} />
        </div>
        <div className="ws-side">
          <Section title="Sleep timer">
            <Segmented<number>
              label="Stop after"
              value={timer}
              choices={TIMERS}
              onChange={setTimer}
              disabled={playing}
            />
            {left !== null && (
              <p className="what" role="status">
                Fades out in about {left} min
              </p>
            )}
          </Section>
        </div>
      </main>
      <ActionBar>
        <Button variant="primary" grow onClick={() => (playing ? stop(0.5) : start())}>
          {playing ? "Stop" : "Play"}
        </Button>
      </ActionBar>
    </>
  );
}
