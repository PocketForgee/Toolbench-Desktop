// Tone Generator: a WebAudio oscillator you can retune while it plays, and Save WAV of the same tone.
import { SoundWave } from "../ui/pcStart";
import { PC } from "../ui/motion";
import { useEffect, useRef, useState } from "react";
import { ActionBar } from "../shell/frame";
import { About, saveBytes, type AnyDef } from "../templates/common";
import { Button, Chip, Section, Segmented, Slider } from "../ui/kit";
import { audio, encodeWav, toneSamples, type Wave } from "./audio/dsp";

const WAVES: [Wave, string][] = [
  ["sine", "Sine"],
  ["square", "Square"],
  ["triangle", "Triangle"],
  ["sawtooth", "Sawtooth"],
];
const PRESETS: [number, string][] = [
  [50, "50 Hz hum"],
  [60, "60 Hz hum"],
  [261.63, "Middle C"],
  [440, "A 440"],
  [1000, "1 kHz test"],
  [8000, "8 kHz"],
  [15000, "15 kHz"],
];
// The slider runs on a log scale so each octave gets the same room: position 0–1000 maps 20 Hz–20 kHz.
const toHz = (p: number) => Math.round(20 * 1000 ** (p / 1000) * 100) / 100;
const toPos = (hz: number) => (Math.log(hz / 20) / Math.log(1000)) * 1000;

export default function ToneGenerator({ def }: { def: AnyDef }) {
  const [hz, setHz] = useState(440);
  const [wave, setWave] = useState<Wave>("sine");
  const [vol, setVol] = useState(30);
  const [secs, setSecs] = useState(5);
  const [on, setOn] = useState(false);
  const node = useRef<{ osc: OscillatorNode; gain: GainNode } | null>(null);

  const stop = () => {
    const n = node.current;
    if (n) {
      const t = n.gain.context.currentTime;
      n.gain.gain.setTargetAtTime(0, t, 0.01);
      n.osc.stop(t + 0.1);
    }
    node.current = null;
    setOn(false);
  };
  const start = () => {
    const ctx = audio();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = wave;
    osc.frequency.value = hz;
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(vol / 100, ctx.currentTime, 0.01);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    node.current = { osc, gain };
    setOn(true);
  };
  useEffect(() => () => node.current?.osc.stop(), []);
  useEffect(() => {
    const n = node.current;
    if (!n) return;
    n.osc.frequency.setTargetAtTime(hz, n.osc.context.currentTime, 0.01);
    n.osc.type = wave;
    n.gain.gain.setTargetAtTime(vol / 100, n.gain.context.currentTime, 0.01);
  }, [hz, wave, vol]);

  return (
    <>
      <main className="main screen">
        <About def={def} />
        <div className="dial">
          <div className="big num" style={{ textAlign: "center", padding: "12px 0" }} role="status">
            {hz.toLocaleString("en-US")} Hz
          </div>
          {PC && <SoundWave shape={wave} hz={hz} />}
          <Slider
            label="Frequency"
            value={toPos(hz)}
            min={0}
            max={1000}
            step={1}
            ends={["20 Hz", "20 kHz"]}
            format={() => `${hz} Hz`}
            onChange={(p) => setHz(toHz(p))}
          />
          <label className="field">
            <span>Exact frequency (Hz)</span>
            <input
              className="input num"
              type="number"
              min={20}
              max={20000}
              step={0.01}
              value={hz}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (Number.isFinite(v) && v >= 20 && v <= 20000) setHz(v);
              }}
            />
          </label>
        </div>
        <div className="ws-side">
          <Section title="Presets">
            <div className="chips">
              {PRESETS.map(([f, l]) => (
                <Chip key={l} onClick={() => setHz(f)}>
                  {l}
                </Chip>
              ))}
            </div>
          </Section>
          <Section title="Sound">
            <Segmented<Wave> label="Waveform" value={wave} choices={WAVES} onChange={setWave} />
            <Slider label="Volume" value={vol} min={1} max={100} format={(v) => `${v}%`} onChange={setVol} />
            <p className="what">Start low: high tones and full volume can hurt hearing and small speakers.</p>
          </Section>
          <Section title="Save as a sound file">
            <Slider label="Length" value={secs} min={1} max={60} format={(v) => `${v} s`} onChange={setSecs} />
          </Section>
        </div>
      </main>
      <ActionBar>
        <Button
          onClick={() =>
            void saveBytes(`tone-${hz}Hz-${wave}.wav`, encodeWav(toneSamples(hz, wave, secs, vol / 100)), "audio/wav")
          }
        >
          Save WAV
        </Button>
        <Button variant="primary" grow onClick={on ? stop : start}>
          {on ? "Stop" : "Play"}
        </Button>
      </ActionBar>
    </>
  );
}
