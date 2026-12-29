// Webcam Recorder: camera and mic through MediaRecorder; save as recorded (WebM) or as MP4 for every player.
import { useEffect, useRef, useState } from "react";
import { saveFiles } from "../core/files";
import { ActionBar } from "../shell/frame";
import { mayReplace, useHold } from "../shell/unsaved";
import { Ready, errorText, saveBytes, type AnyDef } from "../templates/common";
import { cacheFile, h264, media } from "../tools/_lib/media";
import { Button, Card, Section, Segmented } from "../ui/kit";
import { cameraError, stamp, type Facing } from "./camera";
import { clockOf, record } from "./recorder";

type Take = { bytes: Uint8Array; ext: string; mime: string; url: string; name: string };

export default function WebcamRecorder({ def }: { def: AnyDef }) {
  const view = useRef<HTMLVideoElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [facing, setFacing] = useState<Facing>("user");
  const [quality, setQuality] = useState<"720" | "1080">("720");
  const [rec, setRec] = useState<{ r: ReturnType<typeof record>; t0: number } | null>(null);
  const [ms, setMs] = useState(0);
  const [take, setTake] = useState<Take | null>(null);
  const [fmt, setFmt] = useState<"mp4" | "webm">("mp4");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => () => stream?.getTracks().forEach((t) => t.stop()), [stream]);
  useEffect(() => {
    if (stream && view.current) {
      view.current.srcObject = stream;
      void view.current.play().catch(() => {});
    }
  }, [stream]);
  useEffect(() => {
    if (!rec) return;
    const t = setInterval(() => setMs(performance.now() - rec.t0), 250);
    return () => clearInterval(t);
  }, [rec]);
  useEffect(() => () => void (take && URL.revokeObjectURL(take.url)), [take]);

  const open = async (f = facing, q = quality) => {
    setErr(null);
    stream?.getTracks().forEach((t) => t.stop());
    try {
      const h = +q;
      setStream(
        await navigator.mediaDevices.getUserMedia({
          video: { facingMode: f, height: { ideal: h }, width: { ideal: (h * 16) / 9 } },
          audio: true,
        }),
      );
    } catch (e) {
      setStream(null);
      setErr(cameraError(e).replace("Camera access", "Camera or microphone access"));
    }
  };
  const [safe, setSafe] = useState("");
  const loose = !!take && take.name !== safe;
  useHold(!!rec || loose);
  const start = async () => {
    if (!stream || !(await mayReplace(loose))) return;
    setTake(null);
    setMs(0);
    setRec({ r: record(stream, "video", quality === "1080" ? 6_000_000 : 3_000_000), t0: performance.now() });
  };
  const stop = async () => {
    if (!rec) return;
    const bytes = await rec.r.stop();
    const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: rec.r.mime }));
    setTake({ bytes, ext: rec.r.ext, mime: rec.r.mime, url, name: `video-${stamp()}` });
    setRec(null);
  };
  const save = async () => {
    if (!take) return;
    setErr(null);
    setBusy(true);
    try {
      if (fmt === "webm" || take.ext === "mp4") {
        if (await saveBytes(`${take.name}.${take.ext}`, take.bytes, take.mime)) setSafe(take.name);
        return;
      }
      const src = await cacheFile(`${take.name}.${take.ext}`, take.bytes, take.mime);
      const job = {
        args: [
          "-i",
          "{in}",
          "-map",
          "0:v:0",
          "-map",
          "0:a:0?",
          "-vf",
          "scale=trunc(iw/2)*2:trunc(ih/2)*2,fps=30",
          "{v}",
          "-c:a",
          "aac",
          "-b:a",
          "128k",
          "-movflags",
          "+faststart",
          "{out}",
        ],
        out: "{stem}.mp4",
        ...h264(quality === "1080" ? 6000 : 3000),
      };
      const r = await media({ files: [src] }, job, new AbortController().signal);
      if (r.errors.length) throw new Error(r.errors[0]![1]);
      const n = await saveFiles(r.outputs.map((o) => ({ path: o.path, name: o.name, mime: "video/mp4" })));
      if (n) setSafe(take.name);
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
          when={!stream && !take}
          title="Record a video"
          button="Open camera"
          onPick={() => void open()}
        />
        {stream && !take && (
          <Card>
            <video
              ref={view}
              muted
              playsInline
              style={{ width: "100%", transform: facing === "user" ? "scaleX(-1)" : undefined, borderRadius: 8 }}
            />
            {rec && (
              <div className="big num" role="status" style={{ textAlign: "center" }}>
                ● {clockOf(ms)}
              </div>
            )}
          </Card>
        )}
        {take && (
          <Card>
            <video src={take.url} controls playsInline style={{ width: "100%", borderRadius: 8 }} />
          </Card>
        )}
        <div className="ws-side">
          <Section title="Settings">
            <Segmented<Facing>
              label="Camera"
              value={facing}
              choices={[
                ["user", "Front"],
                ["environment", "Back"],
              ]}
              disabled={!!rec}
              onChange={(f) => {
                setFacing(f);
                if (stream) void open(f);
              }}
            />
            <Segmented<"720" | "1080">
              label="Quality"
              value={quality}
              choices={[
                ["720", "720p"],
                ["1080", "1080p"],
              ]}
              disabled={!!rec}
              onChange={(q) => {
                setQuality(q);
                if (stream) void open(facing, q);
              }}
            />
            <Segmented<"mp4" | "webm">
              label="Save as"
              value={fmt}
              choices={[
                ["mp4", "MP4 (plays everywhere)"],
                ["webm", "As recorded (WebM)"],
              ]}
              onChange={setFmt}
            />
          </Section>
        </div>
        {err && (
          <p className="err-inline" role="alert">
            {err}
          </p>
        )}
      </main>
      <ActionBar note="Recordings stay on this device until you save them.">
        {take && (
          <Button onClick={() => void save()} disabled={busy}>
            {busy ? "Converting…" : "Save"}
          </Button>
        )}
        {!stream ? (
          <Button variant="primary" grow onClick={() => void open()}>
            Open camera
          </Button>
        ) : (
          <Button variant="primary" grow onClick={rec ? () => void stop() : start}>
            {rec ? "Stop" : take ? "Record again" : "Record"}
          </Button>
        )}
      </ActionBar>
    </>
  );
}
