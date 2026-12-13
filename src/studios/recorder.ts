// MediaRecorder helpers shared by the voice, webcam and screen recorders.

/** The first container this WebView can record: WebM/Opus on Android's Chromium, MP4 where offered. */
export function pickMime(kind: "audio" | "video"): { mime: string; ext: string } {
  const list =
    kind === "audio"
      ? [
          ["audio/webm;codecs=opus", "webm"],
          ["audio/mp4", "m4a"],
          ["audio/ogg;codecs=opus", "ogg"],
          ["audio/webm", "webm"],
        ]
      : [
          ["video/webm;codecs=vp9,opus", "webm"],
          ["video/webm;codecs=vp8,opus", "webm"],
          ["video/mp4", "mp4"],
          ["video/webm", "webm"],
        ];
  for (const [mime, ext] of list)
    if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(mime!)) return { mime: mime!, ext: ext! };
  throw new Error("This device can't record here.");
}

/** Starts recording `stream`; `stop()` resolves with every byte recorded. */
export function record(stream: MediaStream, kind: "audio" | "video", bitsPerSecond?: number) {
  const { mime, ext } = pickMime(kind);
  const rec = new MediaRecorder(stream, { mimeType: mime, ...(bitsPerSecond ? { bitsPerSecond } : {}) });
  const parts: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
  // Chunks every second, so a crash or a long take never holds one giant buffer.
  rec.start(1000);
  return {
    rec,
    ext,
    mime: mime.split(";")[0]!,
    stop: () =>
      new Promise<Uint8Array>((resolve) => {
        rec.onstop = async () => resolve(new Uint8Array(await new Blob(parts, { type: mime }).arrayBuffer()));
        if (rec.state !== "inactive") rec.stop();
      }),
  };
}

export const clockOf = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
