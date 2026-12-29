// Voice Recorder: the mic through MediaRecorder; save as recorded (Opus) or converted to MP3/M4A by FFmpeg.
import { useEffect, useRef, useState } from "react";
import { saveFiles } from "../core/files";
import { ActionBar } from "../shell/frame";
import { useHold } from "../shell/unsaved";
import { About, errorText, saveBytes, type AnyDef } from "../templates/common";
import { cacheFile, media } from "../tools/_lib/media";
import { Button, Section, Segmented } from "../ui/kit";
import { dbfs } from "./audio/pitch";
import { stamp } from "./camera";
import { listen, micError, openMic } from "./mic";
import { clockOf, record } from "./recorder";

type Take = { bytes: Uint8Array; ext: string; mime: string; url: string; ms: number; name: string };
type Fmt = "original" | "mp3" | "m4a";

export default function VoiceRecorder({ def }: { def: AnyDef }) {
  const [state, setState] = useState<"idle" | "rec" | "paused">("idle");
  const [ms, setMs] = useState(0);
  const [level, setLevel] = useState(-90);
  const [takes, setTakes] = useState<Take[]>([]);
  const [fmt, setFmt] = useState<Fmt>("mp3");
  const [clean, setClean] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const cur = useRef<{ r: ReturnType<typeof record>; m: ReturnType<typeof listen>; t0: number; acc: number } | null>(
    null,
  );

  useEffect(() => {
    if (state !== "rec") return;
    const t = setInterval(() => {
      const c = cur.current;
      if (!c) return;
      setMs(c.acc + performance.now() - c.t0);
      setLevel(dbfs(c.m.read()));
    }, 100);
    return () => clearInterval(t);
  }, [state]);
  const urls = useRef<string[]>([]);
  useEffect(
    () => () => {
      cur.current?.r.rec.stop();
      cur.current?.m.stop();
      urls.current.forEach((u) => URL.revokeObjectURL(u));
    },
    [],
  );

  const [safe, setSafe] = useState<string[]>([]);
  useHold(state !== "idle" || takes.some((t) => !safe.includes(t.name)));

  const start = async () => {
    setErr(null);
    try {
      // "Clean" keeps the phone's own noise suppression and echo cancelling, which suit speech.
      const s = await openMic(!clean);
      cur.current = { r: record(s, "audio", 64000), m: listen(s.clone(), 2048), t0: performance.now(), acc: 0 };
      setMs(0);
      setState("rec");
    } catch (e) {
      setErr(micError(e));
    }
  };
  const pause = () => {
    const c = cur.current!;
    if (state === "rec") {
      c.r.rec.pause();
      c.acc += performance.now() - c.t0;
      setState("paused");
    } else {
      c.r.rec.resume();
      c.t0 = performance.now();
      setState("rec");
    }
  };
  const stop = async () => {
    const c = cur.current!;
    cur.current = null;
    const bytes = await c.r.stop();
    c.m.stop();
    c.r.rec.stream.getTracks().forEach((t) => t.stop());
    const total = state === "rec" ? c.acc + performance.now() - c.t0 : c.acc;
    const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: c.r.mime }));
    urls.current.push(url);
    setTakes((t) => [{ bytes, ext: c.r.ext, mime: c.r.mime, url, ms: total, name: `voice-${stamp()}` }, ...t]);
    setState("idle");
    setLevel(-90);
  };
  const save = async (t: Take) => {
    setErr(null);
    setBusy(t.name);
    try {
      if (fmt === "original") {
        if (await saveBytes(`${t.name}.${t.ext}`, t.bytes, t.mime)) setSafe((s) => [...s, t.name]);
        return;
      }
      const src = await cacheFile(`${t.name}.${t.ext}`, t.bytes, t.mime);
      const enc = fmt === "mp3" ? ["-c:a", "libmp3lame", "-q:a", "4"] : ["-c:a", "aac", "-b:a", "128k"];
      const r = await media(
        { files: [src] },
        { args: ["-i", "{in}", "-map", "0:a:0", ...enc, "{out}"], out: `{stem}.${fmt}` },
        new AbortController().signal,
      );
      if (r.errors.length) throw new Error(r.errors[0]![1]);
      const n = await saveFiles(
        r.outputs.map((o) => ({ path: o.path, name: o.name, mime: fmt === "mp3" ? "audio/mpeg" : "audio/mp4" })),
      );
      if (n) setSafe((s) => [...s, t.name]);
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(null);
    }
  };

  const bar = Math.max(0, Math.min(1, (level + 60) / 60));
  return (
    <>
      <main className="main screen">
        <About def={def} />
        <div className="dial" style={{ textAlign: "center", padding: "12px 0" }} role="status">
          <div className="big num" style={{ fontSize: 56 }}>
            {clockOf(ms)}
          </div>
          <div className="what">{state === "rec" ? "Recording" : state === "paused" ? "Paused" : "Ready"}</div>
          <div className="bar" aria-hidden style={{ maxWidth: 360, margin: "12px auto" }}>
            <i style={{ transform: `scaleX(${Math.max(0.02, bar)})`, transition: "transform 80ms linear" }} />
          </div>
        </div>
        <div className="ws-side">
          <Section title="Settings">
            <Segmented<"clean" | "raw">
              label="Sound"
              value={clean ? "clean" : "raw"}
              choices={[
                ["clean", "Voice (less noise)"],
                ["raw", "Music (untouched)"],
              ]}
              onChange={(v) => setClean(v === "clean")}
              disabled={state !== "idle"}
            />
            <Segmented<Fmt>
              label="Save as"
              value={fmt}
              choices={[
                ["mp3", "MP3"],
                ["m4a", "M4A"],
                ["original", "As recorded (smallest)"],
              ]}
              onChange={setFmt}
            />
          </Section>
        </div>
        {takes.length > 0 && (
          <Section title="Recordings">
            {takes.map((t) => (
              <div key={t.name} style={{ display: "grid", gap: 8, marginBottom: 16 }}>
                <div className="what num">
                  {t.name} · {clockOf(t.ms)}
                </div>
                <audio controls src={t.url} style={{ width: "100%" }} />
                <Button onClick={() => void save(t)} disabled={busy === t.name}>
                  {busy === t.name ? "Converting…" : "Save"}
                </Button>
              </div>
            ))}
          </Section>
        )}
        {err && (
          <p className="err-inline" role="alert">
            {err}
          </p>
        )}
      </main>
      <ActionBar note="Recordings stay on this device until you save them.">
        {state !== "idle" && <Button onClick={pause}>{state === "paused" ? "Resume" : "Pause"}</Button>}
        <Button variant="primary" grow onClick={state === "idle" ? () => void start() : () => void stop()}>
          {state === "idle" ? "Record" : "Stop"}
        </Button>
      </ActionBar>
    </>
  );
}
