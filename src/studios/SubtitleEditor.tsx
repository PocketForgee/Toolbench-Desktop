// Subtitle Editor: cues in a list, the video playing above with the current cue over it, and the sound's waveform
// as a timeline. The video is remuxed into the app cache (no re-encode) so the web view can play a picked file.
import { PC } from "../ui/motion";
import { convertFileSrc } from "@tauri-apps/api/core";
import { useMemo, useRef, useState } from "react";
import { pickFiles, readTextFile, type PickedFile } from "../core/files";
import { ActionBar } from "../shell/frame";
import { useOpener } from "../shell/opener";
import { useUnsaved } from "../shell/unsaved";
import { Ready, errorText, saveText, type AnyDef } from "../templates/common";
import { h264, media } from "../tools/_lib/media";
import { readCues, stamp as ts, toMs, writeSrt, writeVtt, type Cue } from "../tools/_lib/subtitles";
import { Button, Card, Section } from "../ui/kit";

const signal = () => new AbortController().signal;

/** A playable copy of the video in the cache: copied as is when MP4 can hold it, else a quick 480p encode. */
async function playable(f: PickedFile): Promise<string> {
  const copy = await media(
    { files: [f] },
    {
      args: ["-i", "{in}", "-map", "0:v:0", "-map", "0:a:0?", "-c", "copy", "-movflags", "+faststart", "{out}"],
      out: "{stem}-preview.mp4",
    },
    signal(),
  ).catch(() => null);
  if (copy?.outputs[0]) return copy.outputs[0].path;
  const r = await media(
    { files: [f] },
    {
      args: ["-i", "{in}", "-map", "0:v:0", "-map", "0:a:0?", "-vf", "scale=-2:480", "{v}", "-c:a", "aac", "{out}"],
      out: "{stem}-preview.mp4",
      ...h264(1200),
    },
    signal(),
  );
  if (!r.outputs[0]) throw new Error(r.errors[0]?.[1] ?? "This video can't be previewed.");
  return r.outputs[0].path;
}

async function waveform(f: PickedFile): Promise<string | null> {
  const r = await media(
    { files: [f] },
    {
      args: [
        "-i",
        "{in}",
        "-filter_complex",
        "[0:a:0]aformat=channel_layouts=mono,showwavespic=s=3000x120:colors=0x6b7280",
        "-frames:v",
        "1",
        "{out}",
      ],
      out: "{stem}-wave.png",
    },
    signal(),
  ).catch(() => null);
  return r?.outputs[0]?.path ?? null;
}

export default function SubtitleEditor({ def }: { def: AnyDef }) {
  const [cues, setCues] = useState<Cue[]>([]);
  const [name, setName] = useState("subtitles");
  const [video, setVideo] = useState<string | null>(null);
  const [wave, setWave] = useState<string | null>(null);
  const [dur, setDur] = useState(0);
  const [t, setT] = useState(0);
  const [sel, setSel] = useState<number | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const v = useRef<HTMLVideoElement>(null);

  const sorted = useMemo(() => [...cues].sort((a, b) => a.start - b.start), [cues]);
  const live = sorted.find((c) => t * 1000 >= c.start && t * 1000 < c.end);

  const { kept, free } = useUnsaved(cues, cues.length > 0);
  const saveAs = async (ext: string, text: string, mime: string) => {
    if (await saveText(`${name}.${ext}`, text, mime)) kept();
  };
  const openSubs = async () => {
    setErr(null);
    const [f] = await pickFiles([], false);
    if (!f || !(await free())) return;
    try {
      const list = readCues(await readTextFile(f));
      if (!list.length) throw new Error("No subtitles found in that file.");
      setCues(list);
      kept(list);
      setName(f.name.replace(/\.(srt|vtt)$/i, ""));
      setSel(0);
    } catch (e) {
      setErr(errorText(e));
    }
  };
  const openVideo = async () => {
    setErr(null);
    const [f] = await pickFiles(["video/*"], false);
    if (!f) return;
    setBusy("Preparing the video…");
    try {
      setVideo(convertFileSrc(await playable(f)));
      const w = await waveform(f);
      setWave(w ? convertFileSrc(w) : null);
      if (name === "subtitles") setName(f.name.replace(/\.[^.]+$/, ""));
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(null);
    }
  };
  useOpener((files) => (/\.(srt|vtt|txt)$/i.test(files?.[0]?.name ?? ".srt") ? openSubs() : openVideo()));

  const edit = (i: number, patch: Partial<Cue>) =>
    setCues((cs) => cs.map((c, k) => (k === i ? { ...c, ...patch } : c)));
  const add = () => {
    const start = Math.round(t * 1000);
    setCues((cs) => [...cs, { start, end: start + 2000, text: "", settings: "" }]);
    setSel(cues.length);
  };
  const seek = (ms: number) => {
    if (v.current) v.current.currentTime = ms / 1000;
    setT(ms / 1000);
  };
  const cur = sel != null ? cues[sel] : undefined;
  const bad = cues.findIndex((c) => !(c.end > c.start) || !c.text.trim());
  const span = Math.max(dur * 1000, ...cues.map((c) => c.end), 1);

  const start = PC && !video && !cues.length && !err;
  return (
    <>
      <main className="main screen">
        <Ready
          def={def}
          when={start}
          title="Open a video or its subtitles"
          button="Open video"
          disabled={!!busy}
          onPick={() => void openVideo()}
          more={["Open .srt / .vtt", () => void openSubs()]}
        >
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <Button onClick={() => void openSubs()}>Open .srt / .vtt</Button>
            <Button onClick={() => void openVideo()} disabled={!!busy}>
              {video ? "Change video" : "Open video"}
            </Button>
          </div>
        </Ready>
        {busy && (
          <p className="what" role="status">
            {busy}
          </p>
        )}
        {video && (
          <Card>
            <div style={{ position: "relative" }}>
              <video
                ref={v}
                src={video}
                controls
                playsInline
                style={{ width: "100%", borderRadius: 8, display: "block" }}
                onTimeUpdate={(e) => setT(e.currentTarget.currentTime)}
                onLoadedMetadata={(e) => setDur(e.currentTarget.duration || 0)}
              />
              {live && (
                <div
                  style={{
                    position: "absolute",
                    left: "8%",
                    right: "8%",
                    bottom: 48,
                    textAlign: "center",
                    color: "#fff",
                    background: "rgba(0,0,0,.6)",
                    borderRadius: 6,
                    padding: "4px 8px",
                    whiteSpace: "pre-line",
                    pointerEvents: "none",
                  }}
                >
                  {live.text.replace(/<[^>]+>/g, "")}
                </div>
              )}
            </div>
          </Card>
        )}
        {(video || cues.length > 0) && (
          <div
            role="slider"
            aria-label="Timeline"
            aria-valuemin={0}
            aria-valuemax={Math.round(span / 1000)}
            aria-valuenow={Math.round(t)}
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight") seek(Math.min(span, t * 1000 + 1000));
              if (e.key === "ArrowLeft") seek(Math.max(0, t * 1000 - 1000));
            }}
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              seek(((e.clientX - r.left) / r.width) * span);
            }}
            style={{
              position: "relative",
              height: 72,
              margin: "12px 0",
              border: "1px solid var(--color-line)",
              borderRadius: 6,
              overflow: "hidden",
              cursor: "pointer",
            }}
          >
            {wave && (
              <img
                src={wave}
                alt=""
                style={{
                  position: "absolute",
                  inset: 0,
                  width: "100%",
                  height: "100%",
                  objectFit: "fill",
                  opacity: 0.6,
                }}
              />
            )}
            {sorted.map((c) => (
              <div
                key={`${c.start}-${c.end}-${c.text.slice(0, 8)}`}
                style={{
                  position: "absolute",
                  top: 6,
                  bottom: 6,
                  left: `${(c.start / span) * 100}%`,
                  width: `${Math.max(0.3, ((c.end - c.start) / span) * 100)}%`,
                  background: c === cur ? "var(--color-accent)" : "var(--color-hl)",
                  opacity: 0.55,
                  borderRadius: 3,
                }}
              />
            ))}
            <div
              style={{
                position: "absolute",
                top: 0,
                bottom: 0,
                width: 2,
                background: "var(--color-ink)",
                left: `${((t * 1000) / span) * 100}%`,
              }}
            />
          </div>
        )}
        {!start && (
          <div className="ws-side ws-even">
            {cur && sel != null && (
              <Section title={`Cue ${sel + 1}`}>
                <div style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 8, alignItems: "end" }}>
                  <label className="field">
                    <span>Start</span>
                    <input
                      className="input num"
                      defaultValue={ts(cur.start, ",")}
                      key={`s${sel}-${cur.start}`}
                      onBlur={(e) => {
                        try {
                          edit(sel, { start: toMs(e.target.value) });
                        } catch {
                          setErr("Type a time like 00:01:02,500.");
                        }
                      }}
                    />
                  </label>
                  <Button onClick={() => edit(sel, { start: Math.round(t * 1000) })} disabled={!video}>
                    Set to now
                  </Button>
                  <label className="field">
                    <span>End</span>
                    <input
                      className="input num"
                      defaultValue={ts(cur.end, ",")}
                      key={`e${sel}-${cur.end}`}
                      onBlur={(e) => {
                        try {
                          edit(sel, { end: toMs(e.target.value) });
                        } catch {
                          setErr("Type a time like 00:01:04,000.");
                        }
                      }}
                    />
                  </label>
                  <Button onClick={() => edit(sel, { end: Math.round(t * 1000) })} disabled={!video}>
                    Set to now
                  </Button>
                </div>
                <label className="field">
                  <span>Text</span>
                  <textarea
                    className="input"
                    rows={3}
                    value={cur.text}
                    onChange={(e) => edit(sel, { text: e.target.value })}
                  />
                </label>
                <div style={{ display: "flex", gap: 8 }}>
                  <Button onClick={() => seek(cur.start)} disabled={!video}>
                    Play from here
                  </Button>
                  <Button
                    onClick={() => {
                      setCues((cs) => cs.filter((_, k) => k !== sel));
                      setSel(null);
                    }}
                  >
                    Delete cue
                  </Button>
                </div>
              </Section>
            )}
            <Section title={`Cues (${cues.length})`}>
              {cues.length === 0 && (
                <p className="what">Open a subtitle file, or open a video and add cues as it plays.</p>
              )}
              <ul className="list">
                {cues
                  .map((c, i) => [c, i] as const)
                  .sort((a, b) => a[0].start - b[0].start)
                  .map(([c, i]) => (
                    <li key={i}>
                      <button
                        type="button"
                        className="row"
                        aria-current={i === sel}
                        onClick={() => {
                          setSel(i);
                          if (video) seek(c.start);
                        }}
                        style={{
                          display: "block",
                          width: "100%",
                          textAlign: "left",
                          padding: "8px 4px",
                          fontWeight: i === sel ? 700 : 400,
                        }}
                      >
                        <span className="what num">
                          {ts(c.start, ",")} → {ts(c.end, ",")}
                        </span>
                        <br />
                        {c.text || <em>(empty)</em>}
                      </button>
                    </li>
                  ))}
              </ul>
            </Section>
            {bad >= 0 && (
              <p className="what" role="status">
                Cue {bad + 1} needs text and an end after its start.
              </p>
            )}
            {err && (
              <p className="err-inline" role="alert">
                {err}
              </p>
            )}
          </div>
        )}
      </main>
      <ActionBar>
        <Button onClick={add}>Add cue{video ? " here" : ""}</Button>
        <Button disabled={!cues.length || bad >= 0} onClick={() => void saveAs("vtt", writeVtt(sorted), "text/vtt")}>
          Save VTT
        </Button>
        <Button
          variant="primary"
          grow
          disabled={!cues.length || bad >= 0}
          onClick={() => void saveAs("srt", writeSrt(sorted), "application/x-subrip")}
        >
          Save SRT
        </Button>
      </ActionBar>
    </>
  );
}
