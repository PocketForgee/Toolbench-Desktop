// Frequency Sweep, Binaural Beats and DTMF Tone Generator: synthesised here, played through WebAudio, saved as WAV.
import { Graph } from "../ui/pcStart";
import { SoundWave } from "../ui/pcStart";
import { PC } from "../ui/motion";
import { useEffect, useRef, useState } from "react";
import { ActionBar } from "../shell/frame";
import { About, saveBytes, type AnyDef } from "../templates/common";
import { Button, Chip, Section, Segmented, Slider } from "../ui/kit";
import { audio, binauralSamples, DTMF, dtmfSamples, encodeWav, sweepSamples } from "./audio/dsp";

const RATE = 44100;

/** Plays interleaved samples once; returns a stop function. */
function play(samples: Float32Array, channels: number, onEnd: () => void) {
  const ctx = audio();
  const n = samples.length / channels;
  const buf = ctx.createBuffer(channels, n, RATE);
  for (let c = 0; c < channels; c++) {
    const ch = buf.getChannelData(c);
    for (let i = 0; i < n; i++) ch[i] = samples[i * channels + c]!;
  }
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.connect(ctx.destination);
  src.onended = onEnd;
  src.start();
  return () => src.stop();
}

function usePlayer() {
  const [on, setOn] = useState(false);
  const stopper = useRef<(() => void) | null>(null);
  useEffect(() => () => stopper.current?.(), []);
  return {
    on,
    toggle(make: () => [Float32Array, number]) {
      if (stopper.current) {
        stopper.current();
        stopper.current = null;
        setOn(false);
        return;
      }
      const [s, ch] = make();
      setOn(true);
      stopper.current = play(s, ch, () => {
        stopper.current = null;
        setOn(false);
      });
    },
  };
}

function Sweep({ def }: { def: AnyDef }) {
  const [f0, setF0] = useState(20);
  const [f1, setF1] = useState(20000);
  const [secs, setSecs] = useState(10);
  const [log, setLog] = useState(true);
  const [vol, setVol] = useState(25);
  const p = usePlayer();
  const make = () => sweepSamples(Math.max(1, f0), Math.max(1, f1), secs, log, vol / 100, RATE);
  return (
    <>
      <main className="main screen">
        <About def={def} />
        {PC && (
          <div className="dial">
            <Graph f0={f0} f1={f1} secs={secs} log={log} />
          </div>
        )}
        <div className="ws-side">
          <Section title="Sweep">
            <label className="field">
              <span>From (Hz)</span>
              <input
                className="input num"
                type="number"
                min={1}
                max={22000}
                value={f0}
                onChange={(e) => setF0(Math.max(1, Math.min(22000, +e.target.value || 1)))}
              />
            </label>
            <label className="field">
              <span>To (Hz)</span>
              <input
                className="input num"
                type="number"
                min={1}
                max={22000}
                value={f1}
                onChange={(e) => setF1(Math.max(1, Math.min(22000, +e.target.value || 1)))}
              />
            </label>
            <Slider label="Length" value={secs} min={1} max={60} format={(v) => `${v} s`} onChange={setSecs} />
            <Segmented<"log" | "lin">
              label="Speed"
              value={log ? "log" : "lin"}
              choices={[
                ["log", "Even per octave"],
                ["lin", "Even per Hz"],
              ]}
              onChange={(v) => setLog(v === "log")}
            />
            <Slider label="Volume" value={vol} min={1} max={100} format={(v) => `${v}%`} onChange={setVol} />
            <p className="what">
              Start quiet. Use it to find rattles, check speaker range or test your hearing's top end.
            </p>
          </Section>
        </div>
      </main>
      <ActionBar>
        <Button onClick={() => void saveBytes(`sweep-${f0}-${f1}Hz.wav`, encodeWav(make(), RATE), "audio/wav")}>
          Save WAV
        </Button>
        <Button variant="primary" grow onClick={() => p.toggle(() => [make(), 1])}>
          {p.on ? "Stop" : "Play"}
        </Button>
      </ActionBar>
    </>
  );
}

const BANDS: [number, string][] = [
  [2, "Delta 2 Hz · deep sleep"],
  [6, "Theta 6 Hz · meditation"],
  [10, "Alpha 10 Hz · relaxed"],
  [16, "Beta 16 Hz · focus"],
  [40, "Gamma 40 Hz"],
];
function Binaural({ def }: { def: AnyDef }) {
  const [base, setBase] = useState(200);
  const [beat, setBeat] = useState(10);
  const [mins, setMins] = useState(10);
  const [vol, setVol] = useState(20);
  const p = usePlayer();
  const make = (secs: number) => binauralSamples(base, beat, secs, vol / 100, RATE);
  return (
    <>
      <main className="main screen">
        <About def={def} />
        {PC && (
          <div className="dial">
            <div className="big num">{beat} Hz</div>
            <SoundWave shape="beat" hz={beat} />
          </div>
        )}
        <div className="ws-side">
          <Section title="Beat">
            <div className="chips">
              {BANDS.map(([b, l]) => (
                <Chip key={b} onClick={() => setBeat(b)}>
                  {l}
                </Chip>
              ))}
            </div>
            <Slider
              label="Beat"
              value={beat}
              min={1}
              max={40}
              step={0.5}
              format={(v) => `${v} Hz`}
              onChange={setBeat}
            />
            <Slider
              label="Carrier tone"
              value={base}
              min={100}
              max={500}
              step={5}
              format={(v) => `${v} Hz`}
              onChange={setBase}
            />
            <Slider label="Length" value={mins} min={1} max={60} format={(v) => `${v} min`} onChange={setMins} />
            <Slider label="Volume" value={vol} min={1} max={100} format={(v) => `${v}%`} onChange={setVol} />
            <p className="what">
              Use headphones: each ear gets a slightly different tone ({base - beat / 2} and {base + beat / 2} Hz) and
              the brain hears the {beat} Hz difference. Effects on mood or sleep are not well proven.
            </p>
          </Section>
        </div>
      </main>
      <ActionBar>
        <Button
          onClick={() =>
            void saveBytes(`binaural-${beat}Hz-${mins}min.wav`, encodeWav(make(mins * 60), RATE, 2), "audio/wav")
          }
        >
          Save WAV
        </Button>
        <Button variant="primary" grow onClick={() => p.toggle(() => [make(mins * 60), 2])}>
          {p.on ? "Stop" : "Play"}
        </Button>
      </ActionBar>
    </>
  );
}

const KEYS = ["1", "2", "3", "A", "4", "5", "6", "B", "7", "8", "9", "C", "*", "0", "#", "D"];
function Dtmf({ def }: { def: AnyDef }) {
  const [seq, setSeq] = useState("");
  const [tone, setTone] = useState(100);
  const p = usePlayer();
  const press = (k: string) => {
    setSeq((s) => s + k);
    play(dtmfSamples(k, 150, 0, 0.5, RATE), 1, () => {});
  };
  const clean = seq.toUpperCase().replace(/[^0-9A-D*#,]/g, "");
  return (
    <>
      <main className="main screen">
        <About def={def} />
        <Section title="Keypad">
          <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 8 }}>
            {KEYS.map((k) => (
              <Button key={k} onClick={() => press(k)} aria-label={`Key ${k}: ${DTMF[k]![0]} and ${DTMF[k]![1]} Hz`}>
                {k}
              </Button>
            ))}
          </div>
          <label className="field">
            <span>Number to dial (a comma pauses half a second)</span>
            <input className="input num" value={seq} inputMode="tel" onChange={(e) => setSeq(e.target.value)} />
          </label>
          <Slider
            label="Each tone"
            value={tone}
            min={40}
            max={500}
            step={10}
            format={(v) => `${v} ms`}
            onChange={setTone}
          />
        </Section>
      </main>
      <ActionBar>
        <Button
          disabled={!clean}
          onClick={() =>
            void saveBytes(
              `dtmf-${clean.replace(/[*#,]/g, "_")}.wav`,
              encodeWav(dtmfSamples(clean, tone, 80, 0.5, RATE), RATE),
              "audio/wav",
            )
          }
        >
          Save WAV
        </Button>
        <Button
          variant="primary"
          grow
          disabled={!clean}
          onClick={() => p.toggle(() => [dtmfSamples(clean, tone, 80, 0.5, RATE), 1])}
        >
          {p.on ? "Stop" : "Play number"}
        </Button>
      </ActionBar>
    </>
  );
}

const KIND: Record<string, (p: { def: AnyDef }) => React.JSX.Element> = {
  "frequency-sweep": Sweep,
  "binaural-beats": Binaural,
  "dtmf-tone-generator": Dtmf,
};

export default function SynthStudio({ def }: { def: AnyDef }) {
  const Body = KIND[def.id] ?? Sweep;
  return <Body def={def} />;
}
