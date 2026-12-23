// Audio and video tools: TypeScript builds FFmpeg arguments; the engine's "media" job runs them
// (src-tauri/src/jobs.rs media_job, crates/engine/src/media.rs). Placeholders: {in}, {in0}.., {out}, {v}.
import { invoke } from "@tauri-apps/api/core";
import { PLATFORM } from "../../core/catalog";
import { fmtBytes } from "../../core/format";
import { bytesBody } from "../../core/ipc";
import { runJob, toSrc } from "../../core/jobs";
import { ToolError, type FileJob, type FileRef, type FileResult, type FileSpec } from "../../core/types";

export const AUDIO_EXTS = [
  "mp3",
  "m4a",
  "aac",
  "wav",
  "ogg",
  "oga",
  "opus",
  "flac",
  "amr",
  "3gp",
  "mp4",
  "webm",
  "mkv",
  "mov",
];
export const VIDEO_EXTS = ["mp4", "mov", "m4v", "webm", "mkv", "avi", "3gp"];

export function audioFiles(
  verb: [string, string],
  many = false,
  hint = "MP3, M4A, WAV, OGG, FLAC or a video's sound.",
): FileSpec {
  return {
    accept: ["audio/*", "video/*"],
    exts: AUDIO_EXTS,
    reject: "Not audio. Pick an MP3, M4A, WAV, OGG or FLAC file.",
    noun: ["recording", "recordings"],
    verb,
    hint,
    hand: "done on this phone, nothing uploaded",
    many,
  };
}

export function videoFiles(verb: [string, string], many = false, hint = "MP4, MOV, WebM, MKV or 3GP."): FileSpec {
  return {
    accept: ["video/*"],
    exts: VIDEO_EXTS,
    reject: "Not a video. Pick an MP4, MOV, WebM or MKV file.",
    noun: ["video", "videos"],
    verb,
    hint,
    hand: "done on this phone, nothing uploaded",
    many,
  };
}

export interface MediaJob {
  args: string[];
  /** The output's name; {stem} is the input's name without its extension. */
  out: string;
  /** One run per file; otherwise one run with all files as {in0}, {in1}... */
  each?: boolean;
  /** Video encoder arguments that replace {v}: the phone's or graphics card's chip, Windows' own (`alt`), then software. */
  hw?: string[];
  alt?: string[];
  sw?: string[];
  duration?: number;
}

export const media = (input: FileJob, job: MediaJob, signal: AbortSignal): Promise<FileResult> =>
  runJob("media", input, { each: true, ...job }, signal);

/** What the job said per run: which video encoder ran, and FFmpeg's log (filters report into it). */
interface Note {
  /** "system" is Windows' own encoder, on the processor. */
  encoder: "hardware" | "system" | "software" | null;
  log: string;
}
export function notes(r: FileResult): Note[] {
  try {
    return JSON.parse(r.text ?? "[]") as Note[];
  } catch {
    return [];
  }
}

/** The result as the screen shows it: no FFmpeg log, but which encoder made the video. */
export function done(r: FileResult): FileResult {
  const used = notes(r)
    .map((n) => n.encoder)
    .filter(Boolean);
  const text = used.length
    ? PLATFORM === "windows"
      ? used.includes("software")
        ? "Encoded as MPEG-4: this PC has no H.264 encoder (Windows N needs the Media Feature Pack)."
        : used.includes("system")
          ? "Encoded with Windows' own H.264 encoder."
          : "Encoded by the graphics card (H.264)."
      : used.every((e) => e === "hardware")
        ? "Encoded by the phone's video chip (fast, cool)."
        : "Encoded in software: this phone's video chip refused the job, so it took longer. The result plays the same."
    : undefined;
  return { ...r, text };
}

/** H.264 through MediaCodec, or Media Foundation on Windows (which keeps to the bitrate far better on a graphics
 *  card than on the processor); the software stand-in is MPEG-4 Part 2 (no LGPL H.264 encoder exists). */
export function h264(kbps: number) {
  if (PLATFORM === "windows")
    return {
      hw: ["-c:v", "h264_mf", "-hw_encoding", "1", "-b:v", `${Math.round(kbps)}k`, "-pix_fmt", "nv12"],
      alt: ["-c:v", "h264_mf", "-b:v", `${Math.round(kbps)}k`, "-pix_fmt", "nv12"],
      sw: ["-c:v", "mpeg4", "-b:v", `${Math.round(kbps * 1.4)}k`, "-pix_fmt", "yuv420p"],
    };
  return {
    hw: ["-c:v", "h264_mediacodec", "-ndk_codec", "1", "-b:v", `${Math.round(kbps)}k`, "-pix_fmt", "nv12"],
    sw: ["-c:v", "mpeg4", "-b:v", `${Math.round(kbps * 1.4)}k`, "-pix_fmt", "yuv420p"],
  };
}

/** Even sides: hardware encoders refuse odd ones. */
export const EVEN = "scale=trunc(iw/2)*2:trunc(ih/2)*2";

export interface Stream {
  codec_type: string;
  codec_name?: string;
  codec_long_name?: string;
  width?: number;
  height?: number;
  sample_rate?: string;
  channels?: number;
  channel_layout?: string;
  bit_rate?: string;
  avg_frame_rate?: string;
  r_frame_rate?: string;
  pix_fmt?: string;
  duration?: string;
  tags?: Record<string, string>;
  side_data_list?: { rotation?: number }[];
  disposition?: Record<string, number>;
}
export interface Probe {
  format?: {
    format_long_name?: string;
    duration?: string;
    size?: string;
    bit_rate?: string;
    tags?: Record<string, string>;
  };
  streams?: Stream[];
  chapters?: unknown[];
  error?: string;
}

export async function probeAll(files: FileRef[], signal: AbortSignal): Promise<{ name: string; probe: Probe }[]> {
  const r = await runJob("media-probe", { files }, {}, signal);
  return JSON.parse(r.text ?? "[]") as { name: string; probe: Probe }[];
}

export function clock(s: number) {
  if (!Number.isFinite(s) || s < 0) return "–";
  const h = Math.floor(s / 3600);
  const m = Math.floor(s / 60) % 60;
  const sec = s % 60;
  const ss = sec.toFixed(sec < 10 && h === 0 && m === 0 ? 2 : 1).padStart(4, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

/** "29.97" from "30000/1001". */
export function fps(rate?: string) {
  const [a, b] = (rate ?? "").split("/").map(Number);
  if (!a || !b) return null;
  return Math.round((a / b) * 100) / 100;
}

const kbps = (b?: string) => (b && +b ? `${Math.round(+b / 1000)} kb/s` : null);

/** A plain-words report of one probe. */
export function describe(name: string, p: Probe) {
  if (p.error) return `${name}\n  ${p.error}`;
  const f = p.format ?? {};
  const lines = [name];
  lines.push(
    `  ${f.format_long_name ?? "Unknown container"} · ${clock(+(f.duration ?? NaN))} · ${fmtBytes(+(f.size ?? 0))}${kbps(f.bit_rate) ? ` · ${kbps(f.bit_rate)}` : ""}`,
  );
  for (const s of p.streams ?? []) {
    if (s.codec_type === "video" && !s.disposition?.attached_pic) {
      const rot = s.side_data_list?.find((d) => d.rotation != null)?.rotation ?? (s.tags?.rotate ? +s.tags.rotate : 0);
      const parts = [
        `${s.width}×${s.height}`,
        fps(s.avg_frame_rate) ? `${fps(s.avg_frame_rate)} fps` : null,
        s.codec_name?.toUpperCase(),
        s.pix_fmt,
        kbps(s.bit_rate),
        rot ? `turned ${Math.abs(rot)}°` : null,
      ];
      lines.push(`  Video: ${parts.filter(Boolean).join(" · ")}`);
    } else if (s.codec_type === "video") {
      lines.push(`  Cover picture: ${s.width}×${s.height} ${s.codec_name?.toUpperCase() ?? ""}`.trimEnd());
    } else if (s.codec_type === "audio") {
      const ch = s.channels === 1 ? "mono" : s.channels === 2 ? "stereo" : `${s.channels} channels`;
      const parts = [
        s.codec_name?.toUpperCase(),
        s.sample_rate ? `${+s.sample_rate / 1000} kHz` : null,
        ch,
        kbps(s.bit_rate),
        s.tags?.language,
      ];
      lines.push(`  Audio: ${parts.filter(Boolean).join(" · ")}`);
    } else if (s.codec_type === "subtitle") {
      lines.push(`  Subtitles: ${s.codec_name ?? "?"}${s.tags?.language ? ` · ${s.tags.language}` : ""}`);
    }
  }
  const tags = { ...(f.tags ?? {}) };
  const keep = [
    "title",
    "artist",
    "album",
    "album_artist",
    "date",
    "genre",
    "track",
    "comment",
    "creation_time",
    "location",
    "com.android.version",
    "encoder",
  ];
  const shown = keep
    .filter((k) => tags[k])
    .map((k) => `  ${k.replace(/_/g, " ").replace("com.android.version", "Android version")}: ${tags[k]}`);
  if (shown.length) lines.push(...shown);
  if (p.chapters?.length) lines.push(`  Chapters: ${p.chapters.length}`);
  return lines.join("\n");
}

/** Bytes made here (a title drawn as PNG, a list for FFmpeg) as a file the next job can take. */
export async function cacheFile(name: string, bytes: Uint8Array, mime: string): Promise<FileRef> {
  const path = await invoke<string>("write_cache", bytesBody(bytes), { headers: { name } });
  return { name, size: bytes.length, mime, path };
}

/** Jobs that only touch sound: one processor core each, so a PC runs several files side by side. */
export const soundOnly = (jobs: MediaJob[]) =>
  jobs.every((j) => !j.args.some((a) => ["{v}", "-vf", "-filter_complex", "-c:v", "-c"].includes(a)));

/** Probes every file, then runs `build`'s jobs (they need its duration or rate): one file at a time, or on a PC a few
 *  at once when they only touch sound. */
export async function perFile(
  input: FileJob,
  signal: AbortSignal,
  build: (f: FileRef, p: Probe, i: number) => MediaJob[],
): Promise<FileResult> {
  const probes = await probeAll(input.files, signal);
  const n = input.files.length;
  const plans = input.files.map((f, i): MediaJob[] | string => {
    const p = probes[i]?.probe ?? {};
    if (p.error) return p.error;
    try {
      return build(f, p, i);
    } catch (e) {
      return e instanceof Error ? e.message : String(e);
    }
  });
  const parts = plans.map((): FileResult & { logs: Note[] } => ({ outputs: [], errors: [], logs: [] }));
  // How far each file is, in thousandths.
  const at = plans.map(() => 0);
  const tell = (i: number, to: number, last: boolean, error?: string | null) => {
    at[i] = to;
    const done = at.reduce((a, b) => a + b, 0);
    input.onFile?.({ index: last ? i : Number.MAX_SAFE_INTEGER, done, total: n * 1000, error: error ?? null });
  };
  const one = async (i: number) => {
    const plan = plans[i]!;
    const mine = parts[i]!;
    try {
      if (typeof plan === "string") throw new ToolError(plan);
      for (const [k, job] of plan.entries()) {
        const r = await media(
          {
            files: [input.files[i]!],
            onFile: (q) =>
              tell(i, ((k + q.done / q.total) / plan.length) * 1000, k === plan.length - 1 && q.index === 0, q.error),
          },
          job,
          signal,
        );
        mine.outputs.push(...r.outputs.map((o) => ({ ...o, index: i })));
        mine.logs.push(...notes(r));
        if (r.errors.length) throw new ToolError(r.errors[0]![1]);
      }
    } catch (e) {
      if (signal.aborted) throw e;
      const msg = e instanceof Error ? e.message : String(e);
      mine.errors.push([i, msg]);
      tell(i, 1000, true, msg);
    }
  };
  const side =
    PLATFORM === "windows" && plans.every((p) => typeof p === "string" || soundOnly(p))
      ? Math.min(6, Math.max(1, Math.floor((navigator.hardwareConcurrency || 2) / 2)))
      : 1;
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(side, n) }, async () => {
      while (next < n) await one(next++);
    }),
  );
  const all = { outputs: parts.flatMap((p) => p.outputs), errors: parts.flatMap((p) => p.errors) };
  if (!all.outputs.length && all.errors.length) throw new ToolError(all.errors[0]![1]);
  return { ...all, text: JSON.stringify(parts.flatMap((p) => p.logs)) };
}

export const seconds = (p: Probe) => +(p.format?.duration ?? 0) || 0;
export const audioStream = (p: Probe) => p.streams?.find((s) => s.codec_type === "audio");
export const videoStream = (p: Probe) =>
  p.streams?.find((s) => s.codec_type === "video" && !s.disposition?.attached_pic);

/** "1:23", "83", "1:02:03.5" or "83.5" as seconds; null when empty. */
export function parseTime(text: string): number | null {
  const t = String(text ?? "")
    .trim()
    .replace(",", ".");
  if (!t) return null;
  if (!/^\d+(:\d{1,2}){0,2}(\.\d+)?$/.test(t)) throw new ToolError(`"${t}" isn't a time. Type it like 1:30 or 90.`);
  return t.split(":").reduce((acc, part) => acc * 60 + Number(part), 0);
}

/** Seconds as the time fields take them: 75.25 → "1:15.25", 3725 → "1:02:05"; no trailing zeros. */
export function fmtTime(t: number): string {
  const ms = Math.max(0, Math.round(t * 1000));
  const h = Math.floor(ms / 3600000);
  const m = Math.floor(ms / 60000) % 60;
  const sec = (ms % 60000) / 1000;
  const ss = sec
    .toFixed(3)
    .replace(/\.?0+$/, "")
    .padStart(sec < 10 ? 1 : 2, "0");
  const s2 = sec < 10 ? `0${ss}` : ss;
  return h ? `${h}:${String(m).padStart(2, "0")}:${s2}` : `${m}:${s2}`;
}

/** parseTime that never throws: a time the user is still typing reads as `fallback`. */
export function timeOr(text: string, fallback: number | null): number | null {
  try {
    return parseTime(text) ?? fallback;
  } catch {
    return fallback;
  }
}

/** Output format → file extension and FFmpeg audio encoder arguments. */
export const AUDIO_FORMATS = {
  mp3: { ext: "mp3", args: ["-c:a", "libmp3lame", "-q:a", "2"], label: "MP3" },
  m4a: { ext: "m4a", args: ["-c:a", "aac", "-b:a", "192k"], label: "M4A (AAC)" },
  ogg: { ext: "ogg", args: ["-c:a", "libopus", "-b:a", "128k"], label: "OGG (Opus)" },
  opus: { ext: "opus", args: ["-c:a", "libopus", "-b:a", "128k"], label: "Opus" },
  flac: { ext: "flac", args: ["-c:a", "flac"], label: "FLAC (lossless)" },
  wav: { ext: "wav", args: ["-c:a", "pcm_s16le"], label: "WAV" },
} as const;
export type AudioFormat = keyof typeof AUDIO_FORMATS;
export const AUDIO_CHOICES = Object.entries(AUDIO_FORMATS).map(([k, v]) => [k, v.label] as [AudioFormat, string]);

/** Keep the file's own format where we can write it; others become M4A. */
export function sameFormat(name: string): AudioFormat {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  return ext === "oga" ? "ogg" : ext in AUDIO_FORMATS ? (ext as AudioFormat) : "m4a";
}

export const FORMAT_FIELD = {
  key: "format",
  label: "Save as",
  type: "select" as const,
  choices: [["same", "Same as the original"], ...AUDIO_CHOICES] as [string, string][],
};

/** One audio file through `filters`, saved in `format` ("same" keeps the original's where possible). */
export function audioJob(f: FileRef, format: string, suffix: string, filters: string[], pre: string[] = []): MediaJob {
  const fmt = format === "same" || !(format in AUDIO_FORMATS) ? sameFormat(f.name) : (format as AudioFormat);
  const F = AUDIO_FORMATS[fmt];
  return {
    args: [
      ...pre,
      "-i",
      "{in}",
      "-map",
      "0:a:0",
      "-map_metadata",
      "0",
      ...(filters.length ? ["-af", filters.join(",")] : []),
      ...F.args,
      "{out}",
    ],
    out: `{stem}${suffix ? "-" + suffix : ""}.${F.ext}`,
  };
}

/** Three example notes for file tools: their checks live in tests/media-tools.test.ts. */
export const checked = (a: string, b: string, c: string) => [
  { name: a, input: { files: [] } },
  { name: `edge: ${b}`, input: { files: [] } },
  { name: `invalid: ${c}`, input: { files: [] } },
];

export const sampleRate = (p: Probe) => +(audioStream(p)?.sample_rate ?? 44100) || 44100;

/** atempo takes 0.5–100 per step; chain steps for slower. */
export function atempo(f: number) {
  const steps: string[] = [];
  let left = f;
  while (left < 0.5) {
    steps.push("atempo=0.5");
    left /= 0.5;
  }
  steps.push(`atempo=${+left.toFixed(6)}`);
  return steps;
}

/** A bitrate that keeps H.264 looking good: about 0.07 bits per pixel per frame, 400 kb/s at least. */
export function kbpsFor(w: number, h: number, rate = 30) {
  return Math.max(400, Math.round((w * h * Math.min(rate || 30, 60) * 0.07) / 1000));
}

/** Width and height as shown: phone videos store landscape frames with a turn. */
export function shownSize(p: Probe): [number, number] {
  const v = videoStream(p);
  const w = v?.width ?? 0;
  const h = v?.height ?? 0;
  const rot = Math.abs(v?.side_data_list?.find((d) => d.rotation != null)?.rotation ?? +(v?.tags?.rotate ?? 0)) % 180;
  return rot === 90 ? [h, w] : [w, h];
}

/** One video re-encoded through `filters` to MP4 (H.264 by the phone's chip, else software). */
export function videoJob(o: {
  filters?: string[];
  afilters?: string[];
  audio?: "keep" | "none";
  kbps: number;
  pre?: string[];
  out: string;
}): MediaJob {
  const audio =
    o.audio === "none"
      ? ["-an"]
      : ["-map", "0:a:0?", ...(o.afilters?.length ? ["-af", o.afilters.join(",")] : []), "-c:a", "aac", "-b:a", "128k"];
  return {
    args: [
      ...(o.pre ?? []),
      "-i",
      "{in}",
      "-map",
      "0:v:0",
      "-vf",
      [...(o.filters ?? []), EVEN, "setsar=1"].join(","),
      "{v}",
      ...audio,
      "-map_metadata",
      "0",
      "-movflags",
      "+faststart",
      "{out}",
    ],
    out: o.out,
    ...h264(o.kbps),
  };
}

/** A picked or engine-made file, read whole (callers cap the size). */
export async function readRef(f: FileRef): Promise<Uint8Array> {
  return new Uint8Array(await invoke<ArrayBuffer>("read_range", { src: await toSrc(f), offset: 0, len: f.size }));
}

/** A run that only analyses (`-f null -`): its log. */
export async function analyse(f: FileRef, filters: string, signal: AbortSignal, extra: string[] = []) {
  const r = await media(
    { files: [f] },
    { args: ["-i", "{in}", ...extra, "-map", "0:a:0", "-af", filters, "-f", "null", "-"], out: "{stem}.none" },
    signal,
  );
  return notes(r)[0]?.log ?? "";
}

/** ffmetadata text: keys and values with = ; # \ and newlines escaped. */
export function ffmetadata(tags: Record<string, string>) {
  const esc = (s: string) => s.replace(/[=;#\\\n]/g, (c) => "\\" + c);
  return (
    ";FFMETADATA1\n" +
    Object.entries(tags)
      .map(([k, v]) => `${esc(k)}=${esc(v)}`)
      .join("\n") +
    "\n"
  );
}

export const IMAGE_EXTS = ["jpg", "jpeg", "png", "webp", "bmp"];

/** A representative frame of the video (first seconds), at most 1280 px wide, for the preview window. */
export async function videoFrame(f: FileRef, signal: AbortSignal): Promise<string> {
  const r = await media(
    { files: [f] },
    {
      args: [
        "-i",
        "{in}",
        "-vf",
        "thumbnail=30,scale='min(1280,iw)':-2",
        "-frames:v",
        "1",
        "-update",
        "1",
        "-q:v",
        "4",
        "{out}",
      ],
      out: "{stem}-preview.jpg",
    },
    signal,
  );
  const path = r.outputs[0]?.path;
  if (!path) throw new ToolError(r.errors[0]?.[1] ?? "No picture in this video.");
  return path;
}
