// Camera and save helpers shared by the camera studios (Webcam Photo, Document Scanner).
import { runJob } from "../core/jobs";
import { errorText } from "../templates/common";

export type Facing = "user" | "environment";

export async function openCamera(facing: Facing, hi = false): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error("This device has no camera the app can use.");
  return navigator.mediaDevices.getUserMedia({
    video: hi ? { facingMode: facing, width: { ideal: 3840 }, height: { ideal: 2160 } } : { facingMode: facing },
    audio: false,
  });
}

export function cameraError(e: unknown): string {
  const name = (e as { name?: string }).name;
  if (name === "NotAllowedError") return "Camera access was refused. Allow it in the phone's settings for this app.";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "No camera found on this device.";
  if (name === "NotReadableError") return "Another app is using the camera. Close it and try again.";
  return errorText(e);
}

/** The video frame as a JPEG data URL, mirrored for the front camera so it looks as it did on screen. */
export function grab(v: HTMLVideoElement, mirror: boolean, quality = 0.92): string {
  const c = document.createElement("canvas");
  c.width = v.videoWidth;
  c.height = v.videoHeight;
  const g = c.getContext("2d")!;
  if (mirror) {
    g.translate(c.width, 0);
    g.scale(-1, 1);
  }
  g.drawImage(v, 0, 0);
  return c.toDataURL("image/jpeg", quality);
}

/** Data URLs saved as engine outputs, so they can be saved or handed on like any tool's files. */
export async function writeOut(items: { name: string; url: string }[], signal = new AbortController().signal) {
  const r = await runJob(
    "write-files",
    { files: [] },
    {
      items: items.map((it, index) => {
        const [head, data] = it.url.split(",");
        return { index, name: it.name, data, mime: /data:([^;]+)/.exec(head ?? "")?.[1] ?? "image/jpeg" };
      }),
    },
    signal,
  );
  return r.outputs;
}

export const stamp = () => new Date().toISOString().slice(0, 19).replace(/[-:]/g, "").replace("T", "-");
