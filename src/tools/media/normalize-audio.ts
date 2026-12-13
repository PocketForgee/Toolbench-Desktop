import { ToolError, type FileJob, type FileResult, type ToolDef } from "../../core/types";
import { FORMAT_FIELD, audioFiles, audioJob, checked, done, notes, probeAll, media } from "../_lib/media";

type Opt = { target: number; format: string };

/** The loudnorm JSON block FFmpeg prints after an analysis pass. */
export function measured(log: string) {
  const m = /\{[^{}]*"input_i"[^{}]*\}/.exec(log);
  if (!m) throw new ToolError("Couldn't measure the loudness: the recording may be silent.");
  const j = JSON.parse(m[0]) as Record<string, string>;
  const v = (k: string) => {
    const x = Number(j[k]);
    if (!Number.isFinite(x)) throw new ToolError("The recording is silent, so there's nothing to even out.");
    return x;
  };
  return {
    i: v("input_i"),
    tp: v("input_tp"),
    lra: v("input_lra"),
    thresh: v("input_thresh"),
    offset: v("target_offset"),
  };
}

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "normalize-audio",
  name: "Normalize Audio",
  category: "Media",
  template: "file",
  keywords: ["normalize volume", "loudness", "lufs", "even out volume", "podcast loudness", "same volume all songs"],
  io: { in: "audio", out: "audio" },
  platforms: ["windows", "android"],
  about:
    "Bring recordings to the same perceived loudness (LUFS), the way streaming services do: measured first, then adjusted in a second pass so quiet files come up and loud ones come down without clipping.",
  file: audioFiles(["Normalizing", "Normalize"], true),
  options: {
    defaults: { target: -16, format: "same" },
    fields: [
      {
        key: "target",
        label: "Loudness",
        type: "segmented",
        choices: [
          [-14, "Music apps (−14)"],
          [-16, "Podcasts (−16)"],
          [-23, "TV (−23)"],
        ],
      },
      FORMAT_FIELD,
    ],
  },
  async run(input, o, ctx) {
    const I = [-14, -16, -23].includes(+o.target) ? +o.target : -16;
    const base = `loudnorm=I=${I}:TP=-1.5:LRA=11`;
    const out: FileResult = { outputs: [], errors: [] };
    // Pass 1 measures each file; pass 2 applies the measured values (linear where possible).
    const probes = await probeAll(input.files, ctx.signal);
    for (const [i, f] of input.files.entries()) {
      if (probes[i]?.probe.error) {
        out.errors.push([i, probes[i]!.probe.error!]);
        continue;
      }
      try {
        const a = await media(
          { files: [f] },
          {
            args: ["-i", "{in}", "-map", "0:a:0", "-af", `${base}:print_format=json`, "-f", "null", "-"],
            out: "{stem}.none",
          },
          ctx.signal,
        );
        const m = measured(notes(a)[0]?.log ?? "");
        const fx = `${base}:measured_I=${m.i}:measured_TP=${m.tp}:measured_LRA=${m.lra}:measured_thresh=${m.thresh}:offset=${m.offset}:linear=true`;
        const job = audioJob(f, o.format, "normalized", [fx, "aresample=48000"]);
        const r = await media({ files: [f] }, job, ctx.signal);
        out.outputs.push(...r.outputs.map((x) => ({ ...x, index: i })));
        input.onFile?.({ index: i, done: i + 1, total: input.files.length, error: null });
      } catch (e) {
        if (ctx.signal.aborted) throw e;
        out.errors.push([i, e instanceof Error ? e.message : String(e)]);
      }
    }
    if (!out.outputs.length && out.errors.length) throw new ToolError(out.errors[0]![1]);
    return done(out);
  },
  examples: checked(
    "a quiet voice note rises to −16 LUFS",
    "a silent file says there's nothing to even out",
    "a picture is refused",
  ),
};
export default def;
