// The video tools' editor: the picked video playing at the top (with the tool's crop box or turn on it), and
// under it a filmstrip timeline with trim handles, a playhead that scrubs the picture, cuts for Split, and
// tappable Start / End / Length times. Everything the timeline changes goes straight into the tool's options.
import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { useEffect, useRef, useState } from "react";
import { inTauri } from "../core/ipc";
import { toSrc } from "../core/jobs";
import type { FileRef } from "../core/types";
import { Icon } from "../design/Icon";
import { fmtTime, media, timeOr } from "../tools/_lib/media";
import { ZoomView } from "../ui/ZoomView";
import { errorText, type AnyDef } from "./common";
import { CropFrame } from "./Stage";

const STEP = 1 / 30;
const TILES = 10;

/** A URL the web view can play the file from: its cache path, or the app's stream of the picked file. */
function useSource(file: FileRef) {
  const key = `${file.uri ?? file.path}|${file.size}`;
  const [got, setGot] = useState<{ key: string; url?: string; err?: string } | null>(null);
  useEffect(() => {
    if (!inTauri()) return;
    let live = true;
    const url = file.path
      ? Promise.resolve(convertFileSrc(file.path))
      : toSrc(file).then((src) =>
          invoke<string>("media_open", { src, mime: file.mime || "video/mp4" }).then((t) => convertFileSrc(t, "media")),
        );
    url.then(
      (u) => live && setGot({ key, url: u }),
      (e) => live && setGot({ key, err: errorText(e) }),
    );
    return () => {
      live = false;
    };
  }, [key, file]);
  return got?.key === key ? got : null;
}

/** The filmstrip: TILES frames side by side in one picture, from keyframes only so a long video is quick. */
function useStrip(file: FileRef, dur: number) {
  const key = `${file.uri ?? file.path}|${file.size}|${dur.toFixed(1)}`;
  const [got, setGot] = useState<{ key: string; src: string } | null>(null);
  useEffect(() => {
    if (!inTauri() || !(dur > 0)) return;
    const abort = new AbortController();
    media(
      { files: [file] },
      {
        args: [
          "-skip_frame",
          "nokey",
          "-i",
          "{in}",
          "-vf",
          `fps=${Math.max(0.01, TILES / dur).toFixed(4)},scale=-2:56,tile=${TILES}x1`,
          "-frames:v",
          "1",
          "-q:v",
          "6",
          "{out}",
        ],
        out: "{stem}-strip.jpg",
      },
      abort.signal,
    ).then(
      (r) => r.outputs[0] && !abort.signal.aborted && setGot({ key, src: convertFileSrc(r.outputs[0].path) }),
      () => {},
    );
    return () => abort.abort();
  }, [key, file, dur]);
  return got?.key === key ? got.src : null;
}

type Drag = "start" | "end" | "head";

export function VideoDeck({
  def,
  file,
  count,
  opts,
  setOpts,
  locked,
}: {
  def: AnyDef;
  file: FileRef;
  count: number;
  opts: Record<string, unknown>;
  setOpts(o: Record<string, unknown>): void;
  locked?: boolean;
}) {
  const src = useSource(file);
  const vid = useRef<HTMLVideoElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const [dur, setDur] = useState(0);
  const [aspect, setAspect] = useState(16 / 9);
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [editing, setEditing] = useState<"start" | "end" | null>(null);
  const film = useStrip(file, dur);
  const tl = def.timeline;
  const o = opts as never;

  const range = tl?.range?.(o);
  const ranged = !!range;
  const start = Math.min(range?.[0] ?? 0, dur || Infinity);
  const end = range ? Math.min(range[1] ?? dur, dur || Infinity) : dur;
  const cuts = tl?.cuts?.(o) ?? [];
  const point = tl?.point?.(o) ?? null;

  // The playhead follows the video smoothly while it plays.
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    const tick = () => {
      const v = vid.current;
      if (v) {
        setT(v.currentTime);
        // Playing a trimmed part stops at its end.
        if (ranged && v.currentTime >= end) {
          v.pause();
          v.currentTime = end;
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, ranged, end]);

  const seek = (s: number) => {
    const v = vid.current;
    const x = Math.max(0, Math.min(dur, s));
    if (v) v.currentTime = x;
    setT(x);
  };
  const toggle = () => {
    const v = vid.current;
    if (!v) return;
    if (v.paused) {
      if (range && (v.currentTime < start || v.currentTime >= end - 0.05)) v.currentTime = start;
      void v.play();
    } else v.pause();
  };
  const setRange = (a: number, b: number | null) => {
    if (!tl?.setRange || locked) return;
    let s0 = Math.max(0, Math.min(a, dur));
    let e0 = b == null ? null : Math.max(0, Math.min(b, dur));
    if (e0 != null && e0 - s0 < 0.1) {
      if (drag === "start") s0 = e0 - 0.1;
      else e0 = s0 + 0.1;
    }
    if (tl.maxLength && (e0 ?? dur) - s0 > tl.maxLength) {
      if (drag === "start") e0 = s0 + tl.maxLength;
      else s0 = (e0 ?? dur) - tl.maxLength;
    }
    const r3 = (x: number) => Math.round(x * 1000) / 1000;
    setOpts(tl.setRange(o, r3(Math.max(0, s0)), r3(Math.min(e0 ?? dur, dur)), dur) as Record<string, unknown>);
  };

  const at = (clientX: number) => {
    const r = strip.current?.getBoundingClientRect();
    return r && dur ? ((clientX - r.left) / r.width) * dur : 0;
  };
  const down = (e: React.PointerEvent<HTMLElement>, what: Drag) => {
    e.preventDefault();
    e.stopPropagation();
    strip.current?.setPointerCapture(e.pointerId);
    vid.current?.pause();
    setDrag(what);
    if (what === "head") seek(at(e.clientX));
  };
  const move = (e: React.PointerEvent) => {
    if (!drag) return;
    const s = at(e.clientX);
    if (drag === "head") return seek(s);
    seek(s);
    if (drag === "start") setRange(s, range?.[1] ?? null);
    else setRange(start, s);
  };
  const up = () => setDrag(null);

  const pct = (s: number) => `${dur ? (Math.max(0, Math.min(dur, s)) / dur) * 100 : 0}%`;
  const split = () => {
    if (!tl?.setCuts || locked || t <= 0.05 || t >= dur - 0.05) return;
    const next = [...new Set([...cuts, Math.round(t * 1000) / 1000])].sort((a, b) => a - b);
    setOpts(tl.setCuts(o, next) as Record<string, unknown>);
  };
  const unsplit = (c: number) =>
    tl?.setCuts &&
    setOpts(
      tl.setCuts(
        o,
        cuts.filter((x) => x !== c),
      ) as Record<string, unknown>,
    );

  if (!inTauri()) return null;
  return (
    <section className="deck" aria-label="Video">
      <ZoomView bar={false} className="stage-box deck-view">
        {src?.err ? (
          <p className="what">{src.err}</p>
        ) : !src?.url ? (
          <div className="stage-wait skel" aria-hidden />
        ) : (
          <CropFrame def={def} aspect={aspect} opts={opts} setOpts={setOpts} locked={locked}>
            {(transform) => (
              <video
                ref={vid}
                src={src.url}
                playsInline
                preload="metadata"
                style={{ transform }}
                aria-label={`Preview of ${file.name}`}
                onLoadedMetadata={(e) => {
                  const v = e.currentTarget;
                  setDur(v.duration || 0);
                  if (v.videoWidth && v.videoHeight) setAspect(v.videoWidth / v.videoHeight);
                  if (range) v.currentTime = start;
                }}
                onPlay={() => setPlaying(true)}
                onPause={(e) => (setPlaying(false), setT(e.currentTarget.currentTime))}
                onSeeked={(e) => setT(e.currentTarget.currentTime)}
                onError={() => undefined}
              />
            )}
          </CropFrame>
        )}
      </ZoomView>

      <div className="deck-bar" role="toolbar" aria-label="Playback">
        <button type="button" className="tb ico" aria-label="Back one frame" onClick={() => seek(t - STEP)}>
          <Icon name="stepback" size={18} />
        </button>
        <button type="button" className="tb ico play" aria-label={playing ? "Pause" : "Play"} onClick={toggle}>
          <Icon name={playing ? "pause" : "play"} size={18} />
        </button>
        <button type="button" className="tb ico" aria-label="Forward one frame" onClick={() => seek(t + STEP)}>
          <Icon name="stepfwd" size={18} />
        </button>
        <span className="tb-note num deck-time">
          {fmtTime(t)} / {fmtTime(dur)}
        </span>
        <span className="tb-fill" />
        {tl?.setCuts && (
          <button type="button" className="tb" disabled={locked} onClick={split}>
            <Icon name="scissors" size={18} />
            Split here
          </button>
        )}
        {tl?.setPoint && (
          <button
            type="button"
            className="tb"
            disabled={locked}
            onClick={() => setOpts(tl.setPoint!(o, Math.round(t * 1000) / 1000) as Record<string, unknown>)}
          >
            <Icon name="camera" size={18} />
            Use this frame
          </button>
        )}
      </div>

      <div
        ref={strip}
        className={"deck-strip" + (drag ? " dragging" : "")}
        onPointerDown={(e) => down(e, "head")}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        role="slider"
        tabIndex={0}
        aria-label="Timeline"
        aria-valuemin={0}
        aria-valuemax={Math.round(dur)}
        aria-valuenow={Math.round(t)}
        aria-valuetext={fmtTime(t)}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") seek(t - (e.shiftKey ? 1 : STEP));
          else if (e.key === "ArrowRight") seek(t + (e.shiftKey ? 1 : STEP));
          else if (e.key === " ") toggle();
          else return;
          e.preventDefault();
        }}
      >
        <div className="deck-film" style={film ? { backgroundImage: `url("${film}")` } : undefined} />
        {range && (
          <>
            <div className="deck-shade" style={{ left: 0, width: pct(start) }} />
            <div className="deck-shade" style={{ left: pct(end), right: 0 }} />
            <div className="deck-sel" style={{ left: pct(start), width: `calc(${pct(end)} - ${pct(start)})` }} />
            {tl?.setRange && !locked && (
              <>
                <span
                  className="deck-grip start"
                  style={{ left: pct(start) }}
                  onPointerDown={(e) => down(e, "start")}
                  aria-hidden
                />
                <span
                  className="deck-grip end"
                  style={{ left: pct(end) }}
                  onPointerDown={(e) => down(e, "end")}
                  aria-hidden
                />
              </>
            )}
          </>
        )}
        {cuts.map((c) => (
          <button
            key={c}
            type="button"
            className="deck-cut"
            style={{ left: pct(c) }}
            aria-label={`Remove the cut at ${fmtTime(c)}`}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => unsplit(c)}
          />
        ))}
        {point != null && <span className="deck-point" style={{ left: pct(point) }} aria-hidden />}
        <span className="deck-head" style={{ left: pct(t) }} aria-hidden />
      </div>

      {range && (
        <div className="deck-times">
          <TimePill
            label="Start"
            value={start}
            editing={editing === "start"}
            onEdit={(on) => setEditing(on ? "start" : null)}
            onSet={(s) => (setRange(s, range[1]), seek(s))}
            onHere={() => setRange(t, range[1])}
            disabled={locked || !tl?.setRange}
          />
          <TimePill
            label="End"
            value={end}
            editing={editing === "end"}
            onEdit={(on) => setEditing(on ? "end" : null)}
            onSet={(s) => (setRange(start, s), seek(s))}
            onHere={() => setRange(start, t)}
            disabled={locked || !tl?.setRange}
          />
          <span className="tpill sel">
            <small>Selected</small>
            <b className="num">{fmtTime(Math.max(0, end - start))}</b>
          </span>
        </div>
      )}
      {cuts.length > 0 && (
        <p className="cap">
          {cuts.length + 1} parts, cut at {cuts.map(fmtTime).join(", ")}. Tap a cut on the strip to remove it.
        </p>
      )}
      {count > 1 && <p className="cap">Showing the first of {count} videos; the same settings apply to all.</p>}
    </section>
  );
}

/** A time that shows as a pill and turns into a field when tapped, for exact typing (to the millisecond). */
function TimePill({
  label,
  value,
  editing,
  onEdit,
  onSet,
  onHere,
  disabled,
}: {
  label: string;
  value: number;
  editing: boolean;
  onEdit(on: boolean): void;
  onSet(s: number): void;
  onHere(): void;
  disabled?: boolean;
}) {
  const [text, setText] = useState("");
  if (editing)
    return (
      <form
        className="tpill edit"
        onSubmit={(e) => {
          e.preventDefault();
          const s = timeOr(text, null);
          if (s != null) onSet(s);
          onEdit(false);
        }}
      >
        <small>{label}</small>
        <input
          className="num"
          autoFocus
          inputMode="decimal"
          value={text}
          aria-label={`${label} time, like 1:05.250`}
          onChange={(e) => setText(e.target.value)}
          onBlur={(e) => e.currentTarget.form?.requestSubmit()}
        />
      </form>
    );
  return (
    <span className="tpill">
      <button
        type="button"
        disabled={disabled}
        aria-label={`${label} ${fmtTime(value)}. Tap to type a time.`}
        onClick={() => (setText(fmtTime(value)), onEdit(true))}
      >
        <small>{label}</small>
        <b className="num">{fmtTime(value)}</b>
      </button>
      <button
        type="button"
        className="here"
        disabled={disabled}
        onClick={onHere}
        aria-label={`${label} at the playhead`}
      >
        <Icon name="pin" size={14} />
      </button>
    </span>
  );
}
