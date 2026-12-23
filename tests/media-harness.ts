// Runs the media tools' real FFmpeg arguments with the developer's own ffmpeg, the way the engine's "media" job
// does (src-tauri/src/jobs.rs media_job): placeholders filled, {v} as the software encoder, outputs listed.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import type { FileRef, FileResult } from "../src/core/types";

export const hasFfmpeg = spawnSync("ffmpeg", ["-version"]).status === 0;
export const root = mkdtempSync(join(tmpdir(), "utk-media-"));
let seq = 0;

const stem = (n: string) => (n.lastIndexOf(".") > 0 ? n.slice(0, n.lastIndexOf(".")) : n);

export function ff(args: string[]) {
  const r = spawnSync("ffmpeg", ["-hide_banner", "-nostdin", "-y", ...args], { encoding: "utf8" });
  return r;
}

/** MEDIA_FF=D:/dev/media/out/win-x64/bin runs the tools through the build the Windows app ships, H.264 included. */
const shipped = process.env.MEDIA_FF;
const runTool = (args: string[]) =>
  shipped
    ? spawnSync(join(shipped, "ffmpeg.exe"), ["-hide_banner", "-nostdin", "-y", ...args], { encoding: "utf8" })
    : ff(args);
const encoder = (o: { hw?: string[]; sw?: string[] }) =>
  (shipped && o.hw?.length ? o.hw.join(" ").replace("h264_mediacodec -ndk_codec 1", "h264_mf").split(" ") : o.sw) ?? [];

export function probe(path: string) {
  const r = spawnSync("ffprobe", ["-v", "error", "-print_format", "json", "-show_format", "-show_streams", path], {
    encoding: "utf8",
  });
  if (r.status !== 0) throw new Error(r.stderr);
  return JSON.parse(r.stdout) as {
    format: { duration?: string; format_name: string; tags?: Record<string, string> };
    streams: {
      codec_type: string;
      codec_name: string;
      width?: number;
      height?: number;
      channels?: number;
      sample_rate?: string;
      nb_frames?: string;
      disposition?: Record<string, number>;
    }[];
  };
}

export function writeCache(name: string, bytes: Uint8Array) {
  const d = join(root, "made", String(seq++));
  mkdirSync(d, { recursive: true });
  const p = join(d, name);
  writeFileSync(p, bytes);
  return p;
}

function allowed(a: string, out: string) {
  const pathlike = a.startsWith("/") || a.startsWith("\\") || /^[a-z]:/i.test(a);
  return !(pathlike || a.includes("://") || a.includes("..") || (a === out && a.includes("/")));
}

export async function fakeJob(
  tool: string,
  job: { files: FileRef[] },
  opts: Record<string, unknown>,
): Promise<FileResult> {
  if (tool === "media-probe") {
    const list = job.files.map((f) => {
      try {
        return { name: f.name, probe: probe(f.path!) };
      } catch (e) {
        return { name: f.name, probe: { error: `Not a media file this can read. ${String(e).split("\n")[0]}` } };
      }
    });
    return { outputs: [], errors: [], text: JSON.stringify(list) };
  }
  if (tool !== "media") throw new Error(`no fake for ${tool}`);
  const o = opts as { args: string[]; out: string; each?: boolean; hw?: string[]; sw?: string[] };
  for (const a of [...o.args, ...(o.hw ?? []), ...(o.sw ?? []), o.out]) {
    if (!allowed(a, o.out)) throw new Error(`argument not allowed: ${a}`);
  }
  const dir = join(root, "out", String(seq++));
  mkdirSync(dir, { recursive: true });
  const units = o.each ? job.files.map((_, i) => [i]) : [job.files.map((_, i) => i)];
  const result: FileResult = { outputs: [], errors: [], text: "" };
  const notes: unknown[] = [];
  for (const unit of units) {
    const first = unit[0] ?? 0;
    const name = o.out.replace("{stem}", stem(job.files[first]?.name ?? "media"));
    const target = join(dir, name);
    const args: string[] = [];
    for (const x of o.args) {
      if (x === "{v}") {
        args.push(...encoder(o));
        continue;
      }
      let y = x.replace("{in}", job.files[first]!.path!).replace("{out}", target);
      unit.forEach((i, k) => (y = y.replaceAll(`{in${k}}`, job.files[i]!.path!)));
      args.push(y);
    }
    const before = new Set(readdirSync(dir));
    const r = runTool(args);
    if (r.status !== 0)
      throw new Error(
        `ffmpeg failed: ${r.stderr.split("\n").filter(Boolean).slice(-3).join(" | ")}\nargs: ${args.join(" ")}`,
      );
    const made = name.includes("%")
      ? readdirSync(dir)
          .filter((f) => !before.has(f))
          .sort()
      : existsSync(target)
        ? [name]
        : [];
    for (const m of made) {
      const p = join(dir, m);
      result.outputs.push({ index: first, name: basename(p), path: p, size: statSync(p).size, mime: "" });
    }
    notes.push({ encoder: o.args.includes("{v}") ? "software" : null, log: r.stderr.slice(-6000) });
  }
  result.text = JSON.stringify(notes);
  return result;
}

/** Test inputs, made once with ffmpeg's own test sources. */
export function fixtures() {
  const d = join(root, "in");
  mkdirSync(d, { recursive: true });
  const make = (name: string, args: string[]) => {
    const p = join(d, name);
    const r = ff([...args, p]);
    if (r.status !== 0) throw new Error(r.stderr);
    return { name, size: statSync(p).size, mime: "", path: p } as FileRef;
  };
  return {
    clip: make("clip.mp4", [
      "-f",
      "lavfi",
      "-i",
      "testsrc=size=320x240:rate=25:duration=3",
      "-f",
      "lavfi",
      "-i",
      "sine=frequency=440:duration=3",
      "-c:v",
      "mpeg4",
      "-c:a",
      "aac",
      "-shortest",
    ]),
    wide: make("wide.mp4", [
      "-f",
      "lavfi",
      "-i",
      "testsrc=size=640x360:rate=30:duration=2",
      "-f",
      "lavfi",
      "-i",
      "sine=frequency=660:duration=2",
      "-c:v",
      "mpeg4",
      "-c:a",
      "aac",
      "-shortest",
    ]),
    tone: make("tone.mp3", ["-f", "lavfi", "-i", "sine=frequency=440:duration=5", "-ac", "2", "-c:a", "libmp3lame"]),
    beat: make("beat.wav", [
      "-f",
      "lavfi",
      "-i",
      "aevalsrc='if(lt(mod(t\\,0.5)\\,0.03)\\,sin(2*PI*1000*t)\\,0)':s=22050:d=12",
    ]),
    gappy: make("gappy.wav", [
      "-f",
      "lavfi",
      "-i",
      "aevalsrc='if(lt(mod(t\\,2)\\,1)\\,0.5*sin(2*PI*300*t)\\,0)':s=22050:d=6",
    ]),
    a: make("a.png", ["-f", "lavfi", "-i", "testsrc=size=400x300:duration=1", "-frames:v", "1"]),
    b: make("b.png", ["-f", "lavfi", "-i", "color=c=orange:size=300x400:duration=1", "-frames:v", "1"]),
    gif: make("anim.gif", ["-f", "lavfi", "-i", "testsrc=size=200x150:rate=10:duration=2"]),
  };
}
