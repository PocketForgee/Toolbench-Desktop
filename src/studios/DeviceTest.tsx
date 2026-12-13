// Mic / Speaker / Webcam Test: each part checks one device, so a call or recording goes right the first time.
import { useEffect, useRef, useState } from "react";
import { About, type AnyDef } from "../templates/common";
import { Button, Card, Section } from "../ui/kit";
import { audio } from "./audio/dsp";
import { dbfs } from "./audio/pitch";
import { cameraError } from "./camera";
import { listen, micError, openMic } from "./mic";
import { record } from "./recorder";

function MicTest() {
  const [on, setOn] = useState(false);
  const [level, setLevel] = useState(-90);
  const [peak, setPeak] = useState(-90);
  const [clip, setClip] = useState<string | null>(null);
  const [rec, setRec] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const m = useRef<{ l: ReturnType<typeof listen>; s: MediaStream } | null>(null);
  useEffect(() => {
    if (!on) return;
    const t = setInterval(() => {
      const d = dbfs(m.current!.l.read());
      setLevel(d);
      setPeak((p) => Math.max(p, d));
    }, 80);
    return () => clearInterval(t);
  }, [on]);
  useEffect(() => () => m.current?.l.stop(), []);
  useEffect(() => () => void (clip && URL.revokeObjectURL(clip)), [clip]);
  const start = async () => {
    setErr(null);
    try {
      const s = await openMic(false);
      m.current = { l: listen(s, 2048), s };
      setOn(true);
    } catch (e) {
      setErr(micError(e));
    }
  };
  const stop = () => {
    m.current?.l.stop();
    m.current = null;
    setOn(false);
  };
  const tryIt = async () => {
    if (!m.current) return;
    setRec(true);
    const r = record(m.current.s, "audio");
    await new Promise((ok) => setTimeout(ok, 3000));
    const bytes = await r.stop();
    setRec(false);
    setClip(URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: r.mime })));
  };
  const verdict = !on
    ? null
    : peak < -60
      ? "Nothing heard yet: speak, or check it isn't muted."
      : peak > -1
        ? "Very loud: it may be clipping. Move back a little."
        : "Working.";
  return (
    <Section title="Microphone">
      <div className="bar" aria-hidden>
        <i
          style={{
            transform: `scaleX(${Math.max(0.02, Math.min(1, (level + 60) / 60))})`,
            transition: "transform 60ms linear",
          }}
        />
      </div>
      {verdict && (
        <p className="what" role="status">
          {verdict} Level {Number.isFinite(level) ? level.toFixed(0) : "−∞"} dBFS.
        </p>
      )}
      <div className="btns" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <Button onClick={on ? stop : () => void start()}>{on ? "Stop mic" : "Test mic"}</Button>
        {on && (
          <Button onClick={() => void tryIt()} disabled={rec}>
            {rec ? "Recording 3 s…" : "Record 3 s and play back"}
          </Button>
        )}
      </div>
      {clip && <audio controls autoPlay src={clip} style={{ width: "100%", marginTop: 8 }} />}
      {err && (
        <p className="err-inline" role="alert">
          {err}
        </p>
      )}
    </Section>
  );
}

function SpeakerTest() {
  const beep = (pan: number) => {
    const ctx = audio();
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const p = ctx.createStereoPanner();
    osc.frequency.value = pan < 0 ? 440 : pan > 0 ? 660 : 550;
    p.pan.value = pan;
    const t = ctx.currentTime;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.3, t + 0.02);
    g.gain.setValueAtTime(0.3, t + 0.9);
    g.gain.linearRampToValueAtTime(0, t + 1);
    osc.connect(g).connect(p).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 1.05);
  };
  return (
    <Section title="Speakers and headphones">
      <p className="what">
        Each button plays a one-second tone. Left should come only from the left, right only from the right.
      </p>
      <div style={{ display: "flex", gap: 8 }}>
        <Button grow onClick={() => beep(-1)}>
          Left
        </Button>
        <Button grow onClick={() => beep(0)}>
          Both
        </Button>
        <Button grow onClick={() => beep(1)}>
          Right
        </Button>
      </div>
    </Section>
  );
}

function CamTest() {
  const v = useRef<HTMLVideoElement>(null);
  const [s, setS] = useState<MediaStream | null>(null);
  const [info, setInfo] = useState("");
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => () => s?.getTracks().forEach((t) => t.stop()), [s]);
  useEffect(() => {
    if (!s || !v.current) return;
    v.current.srcObject = s;
    void v.current.play().catch(() => {});
    const st = s.getVideoTracks()[0]?.getSettings();
    setInfo(st ? `${st.width}×${st.height}${st.frameRate ? ` at ${Math.round(st.frameRate)} fps` : ""}` : "");
  }, [s]);
  const open = async (facing: "user" | "environment") => {
    setErr(null);
    s?.getTracks().forEach((t) => t.stop());
    try {
      setS(
        await navigator.mediaDevices.getUserMedia({
          video: { facingMode: facing, width: { ideal: 1920 } },
          audio: false,
        }),
      );
    } catch (e) {
      setS(null);
      setErr(cameraError(e));
    }
  };
  return (
    <Section title="Camera">
      {s && (
        <Card>
          <video ref={v} muted playsInline style={{ width: "100%", borderRadius: 8 }} />
          <p className="what num">{info}</p>
        </Card>
      )}
      <div style={{ display: "flex", gap: 8 }}>
        <Button grow onClick={() => void open("user")}>
          Front camera
        </Button>
        <Button grow onClick={() => void open("environment")}>
          Back camera
        </Button>
        {s && <Button onClick={() => setS(null)}>Stop</Button>}
      </div>
      {err && (
        <p className="err-inline" role="alert">
          {err}
        </p>
      )}
    </Section>
  );
}

export default function DeviceTest({ def }: { def: AnyDef }) {
  return (
    <main className="main screen" style={{ paddingBottom: 120 }}>
      <About def={def} />
      <MicTest />
      <SpeakerTest />
      <CamTest />
    </main>
  );
}
