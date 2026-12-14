// The preview window of image and video tools: the first picked file, big, with the tool's box drawn on it
// (crop, blur, redact). Where the tool allows, the box is dragged to move it and by a corner to resize it.
// The result after running is shown by Outputs.
import { useEffect, useRef, useState } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import { inTauri } from "../core/ipc";
import { probeImage } from "../core/jobs";
import type { FileRef, FileResult, Rect } from "../core/types";
import { videoFrame } from "../tools/_lib/media";
import { errorText, type AnyDef } from "./common";
import { dragRect, type Grip } from "./stagebox";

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
  const video = def.io.in === "video";
  const { pic, err } = usePicture(file, video);
  const spec = def.stage;
  const frame = useRef<HTMLDivElement>(null);
  const [live, setLive] = useState<Rect | null>(null);
  const drag = useRef<{ grip: Grip; x: number; y: number; start: Rect } | null>(null);

  if (!file || !inTauri()) return null;
  const aspect = pic?.aspect ?? 1;
  const box = live ?? spec?.box?.(opts, aspect) ?? null;
  const ratio = spec?.ratio?.(opts) ?? null;
  const turn = spec?.turn?.(opts);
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
    // A preview with nothing to drag or turn stays small, so the file, options and button stay in view.
    <section className={spec ? "stage" : "stage compact"} aria-label="Preview">
      <div className="stage-box">
        {!pic && !err && <div className="stage-wait skel" aria-hidden />}
        {err && <p className="what">{err}</p>}
        {pic && (
          <div
            ref={frame}
            className="stage-pic"
            style={{ aspectRatio: String(aspect), width: `min(100%, calc(${spec ? 38 : 18}vh * ${aspect}))` }}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
          >
            <img src={pic.src} alt={`Preview of ${file.name}`} style={{ transform }} draggable={false} />
            {box && (
              <div
                className={"stage-crop" + (spec?.round ? " round" : "") + (movable ? " movable" : "")}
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
        )}
      </div>
      <p className="cap">
        {movable
          ? "Drag the box to move it; drag a corner to resize it."
          : video
            ? "A frame from the video."
            : "Preview."}
        {count > 1 ? ` Showing the first of ${count}; the same settings apply to all.` : ""}
      </p>
    </section>
  );
}

/** The finished files, at the top of the screen: pictures, a playable video, a player for sound. */
export function Outputs({ result }: { result: FileResult }) {
  if (!inTauri()) return null;
  const shown = result.outputs.filter((o) => /^(image|video|audio)\//.test(o.mime)).slice(0, 12);
  if (!shown.length) return null;
  const pics = shown.filter((o) => o.mime.startsWith("image/"));
  return (
    <section className="stage" aria-label="Result">
      {pics.length > 0 && (
        <div className={pics.length > 1 ? "stage-grid" : "stage-box"}>
          {pics.map((o) => (
            <img key={o.path} className="stage-out" src={convertFileSrc(o.path)} alt={o.name} />
          ))}
        </div>
      )}
      {shown
        .filter((o) => !o.mime.startsWith("image/"))
        .map((o) =>
          o.mime.startsWith("video/") ? (
            <div key={o.path} className="stage-box">
              <video className="stage-out" src={convertFileSrc(o.path)} controls playsInline preload="metadata" />
            </div>
          ) : (
            <audio key={o.path} src={convertFileSrc(o.path)} controls preload="metadata" style={{ width: "100%" }} />
          ),
        )}
    </section>
  );
}
