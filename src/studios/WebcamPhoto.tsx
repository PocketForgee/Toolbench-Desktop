// Webcam Photo: the device camera, a self-timer, and Save. The photo never leaves the device.
import { useEffect, useRef, useState } from "react";
import { saveFiles, savedIn } from "../core/files";
import { ActionBar } from "../shell/frame";
import { Ready, errorText, type AnyDef } from "../templates/common";
import { Button, Card, Segmented } from "../ui/kit";
import { cameraError, grab, openCamera, stamp, writeOut, type Facing } from "./camera";

export default function WebcamPhoto({ def }: { def: AnyDef }) {
  const video = useRef<HTMLVideoElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [facing, setFacing] = useState<Facing>("user");
  const [timer, setTimer] = useState(0);
  const [count, setCount] = useState(0);
  const [shot, setShot] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => () => stream?.getTracks().forEach((t) => t.stop()), [stream]);
  useEffect(() => {
    if (stream && video.current) {
      video.current.srcObject = stream;
      void video.current.play().catch(() => {});
    }
  }, [stream]);

  const start = async (f = facing) => {
    setErr(null);
    setShot(null);
    stream?.getTracks().forEach((t) => t.stop());
    try {
      setStream(await openCamera(f));
    } catch (e) {
      setStream(null);
      setErr(cameraError(e));
    }
  };
  const flip = () => {
    const f = facing === "user" ? "environment" : "user";
    setFacing(f);
    void start(f);
  };
  const take = async () => {
    for (let s = timer; s > 0; s--) {
      setCount(s);
      await new Promise((r) => setTimeout(r, 1000));
    }
    setCount(0);
    const v = video.current;
    if (!v?.videoWidth) return;
    navigator.vibrate?.(40);
    setShot(grab(v, facing === "user"));
    stream?.getTracks().forEach((t) => t.stop());
    setStream(null);
  };
  const save = async () => {
    if (!shot) return;
    setBusy(true);
    setErr(null);
    try {
      const [out] = await writeOut([{ name: `photo-${stamp()}.jpg`, url: shot }]);
      const n = out ? await saveFiles([out]) : 0;
      setMsg(n ? `Saved to ${savedIn()}.` : null);
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <main className="main screen">
        <Ready
          def={def}
          when={!stream && !shot}
          title="Take a photo"
          button="Start camera"
          onPick={() => void start()}
        />
        {stream && (
          <Card>
            <div style={{ position: "relative" }}>
              <video
                ref={video}
                playsInline
                muted
                aria-label="Camera view"
                style={{
                  width: "100%",
                  borderRadius: 12,
                  background: "#000",
                  transform: facing === "user" ? "scaleX(-1)" : undefined,
                }}
              />
              {count > 0 && (
                <span
                  aria-live="assertive"
                  style={{
                    position: "absolute",
                    inset: 0,
                    display: "grid",
                    placeItems: "center",
                    fontSize: 96,
                    color: "#fff",
                    textShadow: "0 2px 8px #000",
                  }}
                >
                  {count}
                </span>
              )}
            </div>
            <Segmented<number>
              label="Self-timer"
              value={timer}
              choices={[
                [0, "Off"],
                [3, "3 s"],
                [10, "10 s"],
              ]}
              onChange={setTimer}
            />
          </Card>
        )}
        {shot && (
          <Card>
            <img src={shot} alt="The photo you took" style={{ width: "100%", borderRadius: 12 }} />
          </Card>
        )}
        {msg && (
          <p className="what" role="status">
            {msg}
          </p>
        )}
        {err && (
          <p className="err-inline" role="alert">
            {err}
          </p>
        )}
      </main>
      <ActionBar>
        {!stream && !shot && (
          <Button variant="primary" grow onClick={() => void start()}>
            Start camera
          </Button>
        )}
        {stream && (
          <>
            <Button onClick={flip}>Switch camera</Button>
            <Button variant="primary" grow disabled={count > 0} onClick={() => void take()}>
              Take photo
            </Button>
          </>
        )}
        {shot && (
          <>
            <Button onClick={() => void start()}>Retake</Button>
            <Button variant="primary" grow disabled={busy} onClick={() => void save()}>
              Save photo
            </Button>
          </>
        )}
      </ActionBar>
    </>
  );
}
