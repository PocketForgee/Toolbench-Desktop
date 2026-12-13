// Microphone helpers for the live studios (Tuner, Sound Level Meter, Mic test, recorders).
// The WebView asks for RECORD_AUDIO itself the moment a studio opens the mic (Tauri's RustWebChromeClient).
import { errorText } from "../templates/common";
import { audio } from "./audio/dsp";

/** Raw mic audio: no echo cancelling, noise suppression or auto gain, which would skew pitch and level. */
export async function openMic(raw = true): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error("This device has no microphone the app can use.");
  return navigator.mediaDevices.getUserMedia({
    audio: raw ? { echoCancellation: false, noiseSuppression: false, autoGainControl: false } : true,
    video: false,
  });
}

export function micError(e: unknown): string {
  const name = (e as { name?: string }).name;
  if (name === "NotAllowedError")
    return "Microphone access was refused. Allow it in the phone's settings for this app.";
  if (name === "NotFoundError") return "No microphone found on this device.";
  if (name === "NotReadableError") return "Another app is using the microphone. Close it and try again.";
  return errorText(e);
}

/** An analyser on the stream; call `stop` to release the mic. */
export function listen(stream: MediaStream, size = 4096) {
  const ctx = audio();
  const src = ctx.createMediaStreamSource(stream);
  const an = ctx.createAnalyser();
  an.fftSize = size;
  src.connect(an);
  const buf = new Float32Array(size);
  return {
    rate: ctx.sampleRate,
    read() {
      an.getFloatTimeDomainData(buf);
      return buf;
    },
    stop() {
      src.disconnect();
      stream.getTracks().forEach((t) => t.stop());
    },
  };
}
