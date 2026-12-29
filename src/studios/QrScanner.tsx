// QR Code Scanner: the camera, or a photo or screenshot, read with jsQR (Apache-2.0). Nothing leaves the device.
import { useEffect, useRef, useState } from "react";
import { readAll } from "../core/bytes";
import { byteFile, pickFiles, shareText } from "../core/files";
import { ActionBar } from "../shell/frame";
import { useOpener } from "../shell/opener";
import { readPayload } from "../tools/_lib/qr";
import { Ready, copyText, errorText, type AnyDef } from "../templates/common";
import { Button, Card, Section } from "../ui/kit";

type Found = { text: string; from: string };

/** Pixels of an image, scaled so the long side is at most `max`. */
function pixels(src: CanvasImageSource, w: number, h: number, canvas: HTMLCanvasElement, max = 1280) {
  const k = Math.min(1, max / Math.max(w, h));
  canvas.width = Math.max(1, Math.round(w * k));
  canvas.height = Math.max(1, Math.round(h * k));
  const g = canvas.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(src, 0, 0, canvas.width, canvas.height);
  return g.getImageData(0, 0, canvas.width, canvas.height);
}
const reader = () => import("jsqr").then((m) => m.default);

export default function QrScanner({ def }: { def: AnyDef }) {
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [found, setFound] = useState<Found | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const stop = () => {
    stream?.getTracks().forEach((t) => t.stop());
    setStream(null);
  };
  useEffect(() => () => stream?.getTracks().forEach((t) => t.stop()), [stream]);

  // While the camera runs, read about five frames a second until a code turns up.
  useEffect(() => {
    if (!stream || !video.current) return;
    const v = video.current;
    v.srcObject = stream;
    void v.play().catch(() => {});
    let live = true;
    let timer = 0;
    void reader().then((jsQR) => {
      const tick = () => {
        if (!live) return;
        if (v.readyState >= 2 && v.videoWidth && canvas.current) {
          const img = pixels(v, v.videoWidth, v.videoHeight, canvas.current, 800);
          const hit = jsQR(img.data, img.width, img.height, { inversionAttempts: "attemptBoth" });
          if (hit?.data) {
            navigator.vibrate?.(60);
            setFound({ text: hit.data, from: "Camera" });
            stream.getTracks().forEach((t) => t.stop());
            setStream(null);
            return;
          }
        }
        timer = window.setTimeout(tick, 200);
      };
      tick();
    });
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [stream]);

  const camera = async () => {
    setErr(null);
    setFound(null);
    try {
      if (!navigator.mediaDevices?.getUserMedia)
        throw new Error("This device has no camera the app can use. Pick a photo instead.");
      setStream(await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false }));
    } catch (e) {
      const name = (e as { name?: string }).name;
      setErr(
        name === "NotAllowedError"
          ? "Camera access was refused. Allow it in the phone's settings for this app, or pick a photo instead."
          : name === "NotFoundError"
            ? "No camera found. Pick a photo or screenshot instead."
            : errorText(e),
      );
    }
  };
  const photo = async () => {
    stop();
    setErr(null);
    const [f] = await pickFiles(["image/*"], false);
    if (!f) return;
    setBusy(true);
    try {
      const bytes = await readAll(byteFile(f), 40 << 20, "image");
      const bmp = await createImageBitmap(new Blob([bytes as BlobPart])).catch(() => {
        throw new Error("That file isn't an image this device can open (try a JPG or PNG).");
      });
      const jsQR = await reader();
      // Large photos: try a full-detail pass, then a smaller one (helps with noisy, high-resolution camera shots).
      let hit = null;
      for (const max of [1600, 800]) {
        const img = pixels(bmp, bmp.width, bmp.height, canvas.current!, max);
        hit = jsQR(img.data, img.width, img.height, { inversionAttempts: "attemptBoth" });
        if (hit?.data) break;
      }
      bmp.close();
      if (!hit?.data) throw new Error("No QR code found. Crop closer to the code, or use a sharper photo.");
      setFound({ text: hit.data, from: f.name });
    } catch (e) {
      setFound(null);
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  useOpener(photo);

  const p = found && readPayload(found.text);
  return (
    <>
      <main className="main screen">
        <Ready
          def={def}
          when={!stream && !found}
          title="Scan a QR code"
          button="Use the camera"
          onPick={() => void camera()}
          more={["Pick photo", () => void photo()]}
        />
        <canvas ref={canvas} hidden />
        {stream && (
          <Card>
            <video
              ref={video}
              playsInline
              muted
              style={{ width: "100%", borderRadius: 12, background: "#000" }}
              aria-label="Camera view"
            />
            <p className="what">Point the camera at a QR code.</p>
          </Card>
        )}
        {err && (
          <p className="err-inline" role="alert">
            {err}
          </p>
        )}
        {p && found && (
          <Section title={p.kind} right={<span className="what">{found.from}</span>}>
            <Card className="result">
              <table className="table">
                <tbody>
                  {p.rows.map(([k, v], i) => (
                    <tr key={i}>
                      <th scope="row">{k}</th>
                      <td style={{ wordBreak: "break-word" }}>{v}</td>
                      <td>
                        <button className="lnk" onClick={() => void copyText(v)} aria-label={`Copy ${k}`}>
                          Copy
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
            <details>
              <summary className="what">Raw text</summary>
              <pre className="mono" style={{ whiteSpace: "pre-wrap", wordBreak: "break-all" }}>
                {found.text}
              </pre>
            </details>
          </Section>
        )}
      </main>
      <ActionBar>
        {stream ? <Button onClick={stop}>Stop camera</Button> : <Button onClick={() => void camera()}>Camera</Button>}
        <Button disabled={busy} onClick={() => void photo()}>
          {busy ? "Reading…" : "Pick photo"}
        </Button>
        {found && (
          <Button
            variant="primary"
            grow
            onClick={() => void (p?.link ? shareText(p.link, p.kind) : copyText(found.text))}
          >
            {p?.link ? "Share link" : "Copy"}
          </Button>
        )}
      </ActionBar>
    </>
  );
}
