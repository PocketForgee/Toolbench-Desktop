// Magnifier: the back camera with zoom (the camera's own zoom when it has one, else enlarged on screen), the flash
// as a light, and Freeze to hold a frame still for reading.
import { useEffect, useRef, useState } from "react";
import { ActionBar } from "../../shell/frame";
import { About, type AnyDef } from "../../templates/common";
import { Button } from "../../ui/kit";
import { cameraError, openCamera } from "../camera";

type Caps = MediaTrackCapabilities & { zoom?: { min: number; max: number; step?: number }; torch?: boolean };

export default function Magnifier({ def }: { def: AnyDef }) {
  const video = useRef<HTMLVideoElement>(null);
  const track = useRef<MediaStreamTrack | null>(null);
  const [caps, setCaps] = useState<Caps | null>(null);
  const [zoom, setZoom] = useState(2);
  const [light, setLight] = useState(false);
  const [frozen, setFrozen] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let alive = true;
    openCamera("environment", true).then(
      (s) => {
        if (!alive) return s.getTracks().forEach((t) => t.stop());
        stream = s;
        const t = s.getVideoTracks()[0] ?? null;
        track.current = t;
        setCaps((t?.getCapabilities?.() as Caps | undefined) ?? {});
        if (video.current) video.current.srcObject = s;
      },
      (e: unknown) => alive && setErr(cameraError(e)),
    );
    return () => {
      alive = false;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const hw = caps?.zoom;
  const max = hw ? Math.min(hw.max, 10) : 4;
  const min = hw ? Math.max(1, hw.min) : 1;
  useEffect(() => {
    const t = track.current;
    if (!t || !hw) return;
    void t.applyConstraints({ advanced: [{ zoom } as MediaTrackConstraintSet] }).catch(() => {});
  }, [zoom, hw]);
  useEffect(() => {
    const t = track.current;
    if (!t || !caps?.torch) return;
    void t.applyConstraints({ advanced: [{ torch: light } as MediaTrackConstraintSet] }).catch(() => {});
  }, [light, caps]);

  const freeze = () => {
    const v = video.current;
    if (!v) return;
    if (frozen) void v.play();
    else v.pause();
    setFrozen(!frozen);
  };

  return (
    <>
      <main className="main screen" style={{ paddingBottom: 150 }}>
        <About def={def} />
        {err && (
          <p className="err-inline" role="alert">
            {err}
          </p>
        )}
        <div
          style={{
            overflow: "hidden",
            borderRadius: 12,
            background: "#000",
            aspectRatio: "3 / 4",
            maxHeight: "60vh",
            margin: "0 auto",
          }}
        >
          <video
            ref={video}
            autoPlay
            playsInline
            muted
            onClick={freeze}
            style={{ width: "100%", height: "100%", objectFit: "cover", transform: hw ? undefined : `scale(${zoom})` }}
          />
        </div>
        <label className="lf">
          <span>Zoom: {zoom.toFixed(1)}×</span>
          <input
            type="range"
            min={min}
            max={max}
            step={0.1}
            value={Math.min(max, Math.max(min, zoom))}
            onChange={(e) => setZoom(Number(e.target.value))}
          />
        </label>
        <p className="what">Tap the picture to freeze it.</p>
      </main>
      <ActionBar>
        <Button disabled={!caps?.torch} aria-pressed={light} onClick={() => setLight(!light)}>
          {caps && !caps.torch ? "No light" : light ? "Light off" : "Light"}
        </Button>
        <Button variant="primary" grow onClick={freeze}>
          {frozen ? "Unfreeze" : "Freeze"}
        </Button>
      </ActionBar>
    </>
  );
}
