// Flashlight & SOS: the camera flash on and off, SOS in Morse (· · · — — — · · ·) or a strobe. The flash is
// always switched off when the screen closes.
import { invoke } from "@tauri-apps/api/core";
import { useEffect, useRef, useState } from "react";
import { About, errorText, type AnyDef } from "../../templates/common";
import { Button, Segmented } from "../../ui/kit";
import { NOT_HERE, onAndroid } from "./bridge";

type Mode = "on" | "sos" | "strobe";
const DOT = 220;
// On/off durations in ms: three dots, three dashes, three dots, then a word gap.
export const SOS = [1, 1, 1, 1, 1, 3, 3, 1, 3, 1, 3, 3, 1, 1, 1, 1, 1, 7].map((u) => u * DOT);

const torch = (on: boolean) => invoke("plugin:toolkit|torch", { on });

export default function Flashlight({ def }: { def: AnyDef }) {
  const [mode, setMode] = useState<Mode>("on");
  const [running, setRunning] = useState(false);
  const [hz, setHz] = useState(5);
  const [lit, setLit] = useState(false);
  const [err, setErr] = useState<string | null>(onAndroid() ? null : NOT_HERE);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    clearTimeout(timer.current);
    if (!running) {
      void torch(false).then(
        () => setLit(false),
        () => {},
      );
      return;
    }
    let state = false;
    let i = 0;
    const set = (on: boolean) =>
      torch(on).then(
        () => setLit(on),
        (e: unknown) => {
          setErr(errorText(e));
          setRunning(false);
        },
      );
    const step = () => {
      if (mode === "on") return void set(true);
      state = !state;
      void set(state);
      const wait = mode === "sos" ? SOS[i++ % SOS.length]! : 500 / hz;
      timer.current = setTimeout(step, wait);
    };
    step();
    return () => clearTimeout(timer.current);
  }, [running, mode, hz]);

  useEffect(() => () => void torch(false).catch(() => {}), []);
  useEffect(() => {
    const hide = () => document.visibilityState === "hidden" && setRunning(false);
    document.addEventListener("visibilitychange", hide);
    return () => document.removeEventListener("visibilitychange", hide);
  }, []);

  return (
    <main className="main screen">
      <About def={def} />
      {err && (
        <p className="err-inline" role="alert">
          {err}
        </p>
      )}
      <Segmented<Mode>
        label="Mode"
        value={mode}
        choices={[
          ["on", "Light"],
          ["sos", "SOS"],
          ["strobe", "Strobe"],
        ]}
        onChange={setMode}
      />
      {mode === "strobe" && (
        <label className="lf">
          <span>Flashes a second: {hz}</span>
          <input type="range" min={1} max={10} value={hz} onChange={(e) => setHz(Number(e.target.value))} />
        </label>
      )}
      <button
        type="button"
        aria-pressed={running}
        disabled={!!err && !onAndroid()}
        onClick={() => {
          setErr(null);
          setRunning(!running);
        }}
        style={{
          display: "block",
          margin: "24px auto",
          width: 200,
          height: 200,
          borderRadius: "50%",
          fontSize: 28,
          fontWeight: 700,
          border: "3px solid var(--color-line2)",
          background: lit ? "#fde68a" : "var(--color-paper)",
          color: "var(--color-ink)",
        }}
      >
        {running ? "Off" : "On"}
      </button>
      {mode === "strobe" && (
        <p className="what">Strobe light can trigger seizures in people with photosensitive epilepsy.</p>
      )}
      <Button onClick={() => setRunning(false)} disabled={!running}>
        Stop
      </Button>
    </main>
  );
}
