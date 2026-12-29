// The preview window of image and video tools: the first picked file, big, with the tool's box drawn on it
// (crop, blur, redact). Where the tool allows, the box is dragged to move it and by a corner to resize it.
// The result after running is shown by Outputs.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import { inTauri } from "../core/ipc";
import { probeImage } from "../core/jobs";
import type { FileRef, FileResult, Rect } from "../core/types";
import { videoFrame } from "../tools/_lib/media";
import { errorText, type AnyDef } from "./common";
import { dragRect, type Grip } from "./stagebox";
import { Lightbox, ZoomView } from "../ui/ZoomView";
import { PC } from "../ui/motion";
import { fmtBytes } from "../core/format";

const shown = new Map<string, { src: string; aspect: number }>();

/** A picture of `file` for the window: a large thumbnail, or a frame of a video. Cached per file. */
function usePicture(file: FileRef | undefined, video: boolean) {
  const key = file ? `${file.uri ?? file.path}|${file.size}` : "";
  const [got, setGot] = useState<{ key: string; pic?: { src: string; aspect: number }; err?: string } | null>(null);
  useEffect(() => {
    if (!file || !inTauri() || shown.has(key)) return;
    const abort = new AbortController();
    const fail = (err: string) => !abort.signal.aborted && setGot({ key, err });
    (video
      ? videoFrame(file, abort.signal).then((path) => convertFileSrc(path))
      : probeImage(file, 1280).then((p) => convertFileSrc(p.thumb))
    ).then(
      (src) => {
        // The aspect comes from the picture itself once it loads.
        const img = new Image();
        img.onload = () => {
          const pic = { src, aspect: img.naturalWidth / img.naturalHeight || 1 };
          shown.set(key, pic);
          if (!abort.signal.aborted) setGot({ key, pic });
        };
        img.onerror = () => fail("The preview couldn't be shown.");
        img.src = src;
      },
      (e) => fail(errorText(e)),
    );
    return () => abort.abort();
  }, [key, file, video]);
  const mine = got?.key === key ? got : null;
  return { pic: shown.get(key) ?? mine?.pic ?? null, err: mine?.err ?? null };
}

/** The tool's box (crop, blur, a watermark's corner) and turn, drawn over a picture or a playing video. */
export function CropFrame({
  def,
  aspect,
  opts,
  setOpts,
  locked,
  children,
}: {
  def: AnyDef;
  aspect: number;
  opts: Record<string, unknown>;
  setOpts(o: Record<string, unknown>): void;
  locked?: boolean;
  /** The picture or video; it gets the turn as a transform. */
  children(transform: string | undefined): ReactNode;
}) {
  const spec = def.stage;
  const frame = useRef<HTMLDivElement>(null);
  const [live, setLive] = useState<Rect | null>(null);
  const drag = useRef<{ grip: Grip; x: number; y: number; start: Rect } | null>(null);
  const box = live ?? spec?.box?.(opts as never, aspect) ?? null;
  const ratio = spec?.ratio?.(opts as never) ?? null;
  const turn = spec?.turn?.(opts as never);
  const movable = !!spec?.set && !!box && !locked;

  const down = (e: React.PointerEvent<HTMLElement>) => {
    if (!movable || !box) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const grip = (e.currentTarget.dataset.grip ?? "move") as Grip;
    drag.current = { grip, x: e.clientX, y: e.clientY, start: box };
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    const r = frame.current?.getBoundingClientRect();
    if (!d || !r) return;
    setLive(dragRect(d.start, d.grip, (e.clientX - d.x) / r.width, (e.clientY - d.y) / r.height, aspect, ratio));
  };
  const up = () => {
    if (drag.current && live && spec?.set) setOpts(spec.set(opts as never, live, aspect) as Record<string, unknown>);
    drag.current = null;
    setLive(null);
  };

  // A quarter turn swaps the sides, so it is scaled down to stay inside the same space.
  const quarter = turn && Math.abs(turn.deg) % 180 === 90;
  const transform = turn
    ? `scale(${turn.h ? -1 : 1}, ${turn.v ? -1 : 1}) rotate(${turn.deg}deg)${quarter ? ` scale(${Math.min(aspect, 1 / aspect)})` : ""}`
    : undefined;

  return (
    <div
      ref={frame}
      className="stage-pic"
      style={{ aspectRatio: String(aspect), width: `min(100%, calc(30vh * ${aspect}))` }}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
    >
      {children(transform)}
      {box && (
        <div
          className={"stage-crop" + (spec?.round ? " round" : "") + (movable ? " movable" : "")}
          data-nozoom={movable || undefined}
          style={{
            left: `${box.x * 100}%`,
            top: `${box.y * 100}%`,
            width: `${box.w * 100}%`,
            height: `${box.h * 100}%`,
          }}
          onPointerDown={down}
        >
          {movable &&
            (["nw", "ne", "sw", "se"] as const).map((g) => (
              <span key={g} className={`grip ${g}`} data-grip={g} onPointerDown={down} aria-hidden />
            ))}
        </div>
      )}
    </div>
  );
}

/** The preview of a picture tool that draws on the picture: the first file with the tool's box on it. */
export function Stage({
  def,
  file,
  count,
  opts,
  setOpts,
  locked,
}: {
  def: AnyDef;
  file: FileRef | undefined;
  count: number;
  opts: Record<string, unknown>;
  setOpts(o: Record<string, unknown>): void;
  locked?: boolean;
}) {
  const { pic, err } = usePicture(file, false);
  if (!file || !inTauri()) return null;
  const movable = !!def.stage?.set && !locked;
  return (
    <section className="stage" aria-label="Preview">
      <ZoomView bar={false} className="stage-box">
        {!pic && !err && <div className="stage-wait skel" aria-hidden />}
        {err && <p className="what">{err}</p>}
        {pic && (
          <CropFrame def={def} aspect={pic.aspect} opts={opts} setOpts={setOpts} locked={locked}>
            {(transform) => (
              <img src={pic.src} alt={`Preview of ${file.name}`} style={{ transform }} draggable={false} />
            )}
          </CropFrame>
        )}
      </ZoomView>
      <p className="cap">
        {movable ? "Drag the box to move it; drag a corner to resize it." : "Preview. Pinch or double tap to zoom."}
        {count > 1 ? ` Showing the first of ${count}; the same settings apply to all.` : ""}
      </p>
    </section>
  );
}

/** The finished files, at the top of the screen: pictures, a playable video, a player for sound. Each zooms. */
export function Outputs({ result }: { result: FileResult }) {
  const [open, setOpen] = useState<string | null>(null);
  if (!inTauri()) return null;
  const shown = result.outputs.filter((o) => /^(image|video|audio)\//.test(o.mime)).slice(0, 12);
  if (!shown.length) return null;
  const pics = shown.filter((o) => o.mime.startsWith("image/"));
  const big = pics.find((o) => o.path === open);
  return (
    <section className="stage" aria-label="Result">
      {pics.length === 1 && (
        <ZoomView className="stage-box">
          <img className="stage-out" src={convertFileSrc(pics[0]!.path)} alt={pics[0]!.name} draggable={false} />
        </ZoomView>
      )}
      {pics.length > 1 && (
        <div className="stage-grid">
          {pics.map((o) => (
            <button
              key={o.path}
              type="button"
              className="peek"
              aria-label={`Look closer at ${o.name}`}
              onClick={() => setOpen(o.path)}
            >
              <img src={convertFileSrc(o.path)} alt="" />
              {PC && (
                <span className="cap">
                  <span>{o.name}</span>
                  <span className="num">{fmtBytes(o.size)}</span>
                </span>
              )}
            </button>
          ))}
        </div>
      )}
      {big && (
        <Lightbox open onClose={() => setOpen(null)} title={big.name}>
          <img className="lb-pic" src={convertFileSrc(big.path)} alt={big.name} draggable={false} />
        </Lightbox>
      )}
      {shown
        .filter((o) => !o.mime.startsWith("image/"))
        .map((o) =>
          o.mime.startsWith("video/") ? (
            <ZoomView key={o.path} className="stage-box">
              {/* Zoomed in, a drag moves the picture, so the video's own bar steps aside until it is fitted again. */}
              {(scale) => (
                <video
                  className="stage-out"
                  src={convertFileSrc(o.path)}
                  controls={scale === 1}
                  playsInline
                  loop={scale > 1}
                  preload="metadata"
                  onClick={(e) =>
                    scale > 1 && (e.currentTarget.paused ? void e.currentTarget.play() : e.currentTarget.pause())
                  }
                />
              )}
            </ZoomView>
          ) : (
            <audio key={o.path} src={convertFileSrc(o.path)} controls preload="metadata" style={{ width: "100%" }} />
          ),
        )}
    </section>
  );
}

/** A tap on a picked file's thumbnail: the picture (or a frame of the video) full screen, zoomable. */
export function Peek({ file, video, onClose }: { file: FileRef; video: boolean; onClose(): void }) {
  const { pic, err } = usePicture(file, video);
  return (
    <Lightbox open onClose={onClose} title={file.name}>
      {pic ? (
        <img className="lb-pic" src={pic.src} alt={file.name} draggable={false} />
      ) : (
        <p className="what lb-msg">{err ?? "Loading…"}</p>
      )}
    </Lightbox>
  );
}
