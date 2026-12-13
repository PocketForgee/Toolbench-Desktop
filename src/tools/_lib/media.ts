// Audio and video tools: TypeScript builds FFmpeg arguments; the engine's "media" job runs them
// (src-tauri/src/jobs.rs media_job, crates/engine/src/media.rs). Placeholders: {in}, {in0}.., {out}, {v}.
import { fmtBytes } from "../../core/format";
import { runJob } from "../../core/jobs";
import type { FileJob, FileRef, FileResult, FileSpec } from "../../core/types";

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
  /** Video encoder arguments that replace {v}: MediaCodec first on Android, then software. */
  hw?: string[];
  sw?: string[];
  duration?: number;
}

export const media = (input: FileJob, job: MediaJob, signal: AbortSignal): Promise<FileResult> =>
  runJob("media", input, { each: true, ...job }, signal);

/** What the job said per run: which video encoder ran, and FFmpeg's log (filters report into it). */
export function notes(r: FileResult): { encoder: "hardware" | "software" | null; log: string }[] {
  try {
    return JSON.parse(r.text ?? "[]") as { encoder: "hardware" | "software" | null; log: string }[];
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
    ? used.every((e) => e === "hardware")
      ? "Encoded by the phone's video chip (fast, cool)."
      : "Encoded in software: this phone's video chip refused the job, so it took longer. The result plays the same."
    : undefined;
  return { ...r, text };
}

/** H.264 through MediaCodec; the software stand-in is MPEG-4 Part 2 (no LGPL H.264 encoder exists). */
export function h264(kbps: number) {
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
