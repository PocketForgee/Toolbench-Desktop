// Image Viewer: pick pictures, then zoom, pan, turn, step through and play a slideshow. The webview decodes what it
// can (JPG, PNG, WebP, GIF, AVIF, BMP, ICO, SVG via <img>); TIFF gets an engine preview, HEIC Android's decoder.
import { convertFileSrc } from "@tauri-apps/api/core";
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type WheelEvent } from "react";
import { readAll } from "../core/bytes";
import { byteFile, pickFiles, type PickedFile } from "../core/files";
import { runJob } from "../core/jobs";
import { ActionBar } from "../shell/frame";
import { About, errorText, type AnyDef } from "../templates/common";
import { Button, Card } from "../ui/kit";
import { nativeConvert } from "../tools/_lib/convert";

type Shown = { url: string; revoke: boolean; w: number; h: number };

const kb = (n: number) =>
  n >= 1 << 20 ? `${(n / (1 << 20)).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;

async function load(f: PickedFile, signal: AbortSignal): Promise<Shown> {
  const ext = f.name.split(".").pop()?.toLowerCase() ?? "";
  let url: string;
  let revoke = false;
  if (ext === "heic" || ext === "heif") {
    url = convertFileSrc((await nativeConvert(f, "jpg", { quality: 85, maxSide: 2400 })).path);
  } else if (ext === "tif" || ext === "tiff") {
    const r = await runJob(
      "image-ops",
      { files: [f] },
      { ops: [{ op: "resize", width: 2400, height: 2400, fit: "fit" }], format: "png", suffix: "-view" },
      signal,
    );
    if (!r.outputs[0]) throw new Error(r.errors[0]?.[1] ?? "This picture can't be opened.");
    url = convertFileSrc(r.outputs[0].path);
  } else {
    const bytes = await readAll(byteFile(f), 120 << 20, "picture");
    url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: ext === "svg" ? "image/svg+xml" : f.mime || "" }));
    revoke = true;
  }
  const img = new Image();
  img.src = url;
  await img.decode().catch(() => {
    if (revoke) URL.revokeObjectURL(url);
    throw new Error("This picture can't be opened. It may be damaged, or this device can't read its format.");
  });
  return { url, revoke, w: img.naturalWidth, h: img.naturalHeight };
}

export default function ImageViewer({ def }: { def: AnyDef }) {
  const [files, setFiles] = useState<PickedFile[]>([]);
  const [i, setI] = useState(0);
  const [shown, setShown] = useState<Shown | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<[number, number]>([0, 0]);
  const [turn, setTurn] = useState(0);
  const [play, setPlay] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const drag = useRef<[number, number] | null>(null);
  const [grabbing, setGrabbing] = useState(false);

  useEffect(() => {
    const f = files[i];
    if (!f) return;
    const ctl = new AbortController();
    let live = true;
    let got: Shown | null = null;
    load(f, ctl.signal)
      .then((s) => {
        got = s;
        if (live) setShown(s);
        else if (s.revoke) URL.revokeObjectURL(s.url);
      })
      .catch((e) => live && (setShown(null), setErr(errorText(e))));
    return () => {
      live = false;
      ctl.abort();
      if (got?.revoke) URL.revokeObjectURL(got.url);
    };
  }, [files, i]);

  useEffect(() => {
    if (!play || files.length < 2) return;
    const t = setInterval(() => {
      setZoom(1);
      setPan([0, 0]);
      setTurn(0);
      setI((k) => (k + 1) % files.length);
    }, 3000);
    return () => clearInterval(t);
  }, [play, files.length]);

  /** Each new picture starts fitted, unturned and with no old error. */
  const reset = () => {
    setErr(null);
    setZoom(1);
    setPan([0, 0]);
    setTurn(0);
  };
  const step = (d: number) => {
    if (!files.length) return;
    reset();
    setI((k) => (k + d + files.length) % files.length);
  };
  const zoomBy = (k: number) => setZoom((z) => Math.min(8, Math.max(1, z * k)));
  const key = (e: KeyboardEvent) => {
    const act: Record<string, () => void> = {
      ArrowRight: () => step(1),
      ArrowLeft: () => step(-1),
      "+": () => zoomBy(1.25),
      "=": () => zoomBy(1.25),
      "-": () => zoomBy(0.8),
      "0": () => (setZoom(1), setPan([0, 0])),
      r: () => setTurn((t) => (t + 90) % 360),
    };
    if (act[e.key]) {
      e.preventDefault();
      act[e.key]!();
    }
  };
  const pick = async () => {
    const list = await pickFiles(["image/*"], true);
    if (!list.length) return;
    setFiles(list);
    reset();
    setI(0);
  };
  const f = files[i];

  return (
    <>
      <main className="main screen" style={{ paddingBottom: 200 }}>
        <About def={def} />
        {f && (
          <Card>
            <div
              tabIndex={0}
              role="group"
              aria-label="Picture. Arrow keys: previous and next. Plus and minus: zoom. R: turn."
              onKeyDown={key}
              onWheel={(e: WheelEvent) => zoomBy(e.deltaY < 0 ? 1.15 : 0.87)}
              onDoubleClick={() => (zoom > 1 ? (setZoom(1), setPan([0, 0])) : setZoom(2.5))}
              onPointerDown={(e: PointerEvent<HTMLDivElement>) => {
                drag.current = [e.clientX - pan[0], e.clientY - pan[1]];
                setGrabbing(true);
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerMove={(e) =>
                drag.current && zoom > 1 && setPan([e.clientX - drag.current[0], e.clientY - drag.current[1]])
              }
              onPointerUp={() => {
                drag.current = null;
                setGrabbing(false);
              }}
              style={{
                overflow: "hidden",
                height: "62vh",
                display: "grid",
                placeItems: "center",
                background: "#1b1a20",
                borderRadius: 12,
                touchAction: zoom > 1 ? "none" : "pan-y",
                cursor: zoom > 1 ? "grab" : "zoom-in",
              }}
            >
              {shown && (
                <img
                  src={shown.url}
                  alt={f.name}
                  draggable={false}
                  style={{
                    maxWidth: "100%",
                    maxHeight: "100%",
                    transform: `translate(${pan[0]}px, ${pan[1]}px) scale(${zoom}) rotate(${turn}deg)`,
                    transition: grabbing ? "none" : "transform 120ms ease-out",
                  }}
                />
              )}
            </div>
            <p className="what">
              {i + 1} of {files.length} · {f.name}
              {shown ? ` · ${shown.w} × ${shown.h}` : ""} · {kb(f.size)}
            </p>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <Button onClick={() => zoomBy(0.8)} aria-label="Zoom out">
                −
              </Button>
              <Button onClick={() => (setZoom(1), setPan([0, 0]))}>Fit</Button>
              <Button onClick={() => zoomBy(1.25)} aria-label="Zoom in">
                +
              </Button>
              <Button onClick={() => setTurn((t) => (t + 90) % 360)}>Turn</Button>
              {files.length > 1 && (
                <Button onClick={() => setPlay(!play)}>{play ? "Stop slideshow" : "Slideshow"}</Button>
              )}
            </div>
          </Card>
        )}
        {err && (
          <p className="err-inline" role="alert">
            {err}
          </p>
        )}
      </main>
      <ActionBar>
        {files.length > 1 && <Button onClick={() => step(-1)}>Previous</Button>}
        <Button variant={f ? "secondary" : "primary"} grow={!f} onClick={() => void pick()}>
          {f ? "Other pictures" : "Pick pictures"}
        </Button>
        {files.length > 1 && (
          <Button variant="primary" grow onClick={() => step(1)}>
            Next
          </Button>
        )}
      </ActionBar>
    </>
  );
}
