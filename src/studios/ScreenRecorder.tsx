// Screen Recorder. Android: MediaProjection in a foreground service (ScreenRecordService.kt), H.264 by the phone's chip.
// Desktop: the web view's own getDisplayMedia, recorded as WebM.
import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { useEffect, useRef, useState } from "react";
import { saveFiles, savedIn } from "../core/files";
import { ActionBar } from "../shell/frame";
import { mayReplace, useHold } from "../shell/unsaved";
import { Ready, errorText, saveBytes, type AnyDef } from "../templates/common";
import { Button, Card, Section, Segmented } from "../ui/kit";
import { stamp } from "./camera";
import { openMic } from "./mic";
import { clockOf, record } from "./recorder";

const android = () => /Android/i.test(navigator.userAgent);
const clockNow = () => Date.now();
type Status = {
  state: "idle" | "starting" | "recording" | "done" | "error";
  path?: string | null;
  error?: string | null;
  startedAt: number;
  mic: boolean;
};
type Take =
  { kind: "file"; path: string } | { kind: "bytes"; bytes: Uint8Array; url: string; mime: string; ext: string };

export default function ScreenRecorder({ def }: { def: AnyDef }) {
  const [mic, setMic] = useState(true);
  const [size, setSize] = useState<1280 | 1920>(1280);
  const [status, setStatus] = useState<Status>({ state: "idle", startedAt: 0, mic: false });
  const [now, setNow] = useState(0);
  const [take, setTake] = useState<Take | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const desk = useRef<{ r: ReturnType<typeof record>; s: MediaStream } | null>(null);

  const apply = (s: Status) => {
    setStatus(s);
    if (s.state === "done" && s.path) setTake({ kind: "file", path: s.path });
    if (s.state === "error") setErr(s.error ?? "The recording failed.");
    return s;
  };
  const poll = () => invoke<Status>("plugin:toolkit|screen_status").then(apply);
  // A recording keeps going while the app is in the background; pick it up when the screen opens again.
  useEffect(() => {
    if (android()) invoke<Status>("plugin:toolkit|screen_status").then(apply, () => {});
  }, []);
  useEffect(() => {
    if (status.state !== "recording" && status.state !== "starting") return;
    const t = setInterval(() => {
      setNow(clockNow());
      if (android()) invoke<Status>("plugin:toolkit|screen_status").then(apply, () => {});
    }, 1000);
    return () => clearInterval(t);
  }, [status.state]);
  useEffect(() => () => void (take?.kind === "bytes" && URL.revokeObjectURL(take.url)), [take]);

  const [safe, setSafe] = useState<Take | null>(null);
  useHold((!android() && status.state === "recording") || (!!take && take !== safe));
  // Left while recording: the take is gone, so the screen isn't shared any longer either.
  useEffect(() => () => desk.current?.s.getTracks().forEach((t) => t.stop()), []);

  const start = async () => {
    if (!(await mayReplace(!!take && take !== safe))) return;
    setErr(null);
    setNote(null);
    setTake(null);
    try {
      if (android()) {
        let withMic = mic;
        if (mic) {
          // Opening the mic once makes the web view ask for RECORD_AUDIO; the service records it itself.
          try {
            (await openMic(false)).getTracks().forEach((t) => t.stop());
          } catch {
            withMic = false;
            setNote("Recording without sound: microphone access wasn't allowed.");
          }
        }
        const r = await invoke<{ started: boolean }>("plugin:toolkit|screen_start", { mic: withMic, size });
        if (!r.started) return setNote("Screen recording was cancelled.");
        setStatus({ state: "starting", startedAt: clockNow(), mic: withMic });
        return;
      }
      const s = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30 }, audio: false });
      let withMic = mic;
      if (mic)
        try {
          s.addTrack((await openMic(false)).getAudioTracks()[0]!);
        } catch {
          withMic = false;
          setNote("Recording without sound: microphone access wasn't allowed.");
        }
      const r = record(s, "video", size === 1920 ? 8_000_000 : 4_000_000);
      desk.current = { r, s };
      // Stopping from the browser's own "Stop sharing" bar ends the recording too.
      s.getVideoTracks()[0]!.onended = () => void stop();
      setStatus({ state: "recording", startedAt: clockNow(), mic: withMic });
    } catch (e) {
      setErr((e as { name?: string }).name === "NotAllowedError" ? "Screen sharing was not allowed." : errorText(e));
    }
  };
  const stop = async () => {
    if (android()) {
      await invoke("plugin:toolkit|screen_stop");
      for (let i = 0; i < 20; i++) {
        const s = await poll();
        if (s.state !== "recording") break;
        await new Promise((ok) => setTimeout(ok, 250));
      }
      return;
    }
    const d = desk.current;
    if (!d) return;
    desk.current = null;
    const bytes = await d.r.stop();
    d.s.getTracks().forEach((t) => t.stop());
    setTake({
      kind: "bytes",
      bytes,
      url: URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: d.r.mime })),
      mime: d.r.mime,
      ext: d.r.ext,
    });
    setStatus({ state: "done", startedAt: 0, mic });
  };
  const save = async () => {
    if (!take) return;
    try {
      if (take.kind === "file") {
        const n = await saveFiles([{ path: take.path, name: `screen-${stamp()}.mp4`, mime: "video/mp4" }]);
        if (!n) return;
        setNote(`Saved to ${savedIn()}.`);
      } else if (!(await saveBytes(`screen-${stamp()}.${take.ext}`, take.bytes, take.mime))) return;
      setSafe(take);
    } catch (e) {
      setErr(errorText(e));
    }
  };

  const live = status.state === "recording" || status.state === "starting";
  return (
    <>
      <main className="main screen">
        <Ready
          def={def}
          when={!live && !take}
          title="Record your screen"
          button="Start recording"
          onPick={() => void start()}
        />
        {live && (
          <div className="dial" style={{ textAlign: "center", padding: "12px 0" }} role="status">
            <div className="big num" style={{ fontSize: 56 }}>
              ● {clockOf(now - status.startedAt)}
            </div>
            <p className="what">
              Recording. Switch to any app; come back here, or tap Stop in the notification, to finish.
            </p>
          </div>
        )}
        {take && (
          <Card>
            <video
              src={take.kind === "file" ? convertFileSrc(take.path) : take.url}
              controls
              playsInline
              style={{ width: "100%", borderRadius: 8 }}
            />
          </Card>
        )}
        <div className="ws-side">
          <Section title="Settings">
            <Segmented<"on" | "off">
              label="Microphone"
              value={mic ? "on" : "off"}
              choices={[
                ["on", "Record my voice"],
                ["off", "Silent"],
              ]}
              disabled={live}
              onChange={(v) => setMic(v === "on")}
            />
            <Segmented<1280 | 1920>
              label="Quality"
              value={size}
              choices={[
                [1280, "720p"],
                [1920, "1080p"],
              ]}
              disabled={live}
              onChange={setSize}
            />
            <p className="what">
              {android()
                ? "Sound from other apps isn't recorded, only the microphone. Notifications that pop up will show in the video."
                : "Your system asks which screen or window to share."}
            </p>
          </Section>
        </div>
        {note && (
          <p className="what" role="status">
            {note}
          </p>
        )}
        {err && (
          <p className="err-inline" role="alert">
            {err}
          </p>
        )}
      </main>
      <ActionBar note="Recordings stay on this device until you save them.">
        {take && !live && <Button onClick={() => void save()}>Save</Button>}
        <Button variant="primary" grow onClick={live ? () => void stop() : () => void start()}>
          {live ? "Stop" : take ? "Record again" : "Start recording"}
        </Button>
      </ActionBar>
    </>
  );
}
