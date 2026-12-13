import { ToolError, type FileJob, type FileResult, type ToolDef } from "../../core/types";
import { audioFiles, checked, done, parseTime, perFile, seconds } from "../_lib/media";

type Opt = { start: string; length: number; fade: boolean; to: "android" | "iphone" };

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "ringtone-maker",
  name: "Ringtone Maker",
  category: "Media",
  template: "file",
  keywords: ["make ringtone", "song to ringtone", "notification sound", "iphone m4r", "custom ringtone"],
  io: { in: "audio", out: "audio" },
  platforms: ["windows", "android"],
  about:
    "Cut the best part of a song into a ringtone, up to 30 seconds with a gentle fade. Android: save it, then pick it in Settings → Sound → Ringtone. iPhone: an .m4r for Finder or GarageBand.",
  file: audioFiles(["Making ringtone", "Make ringtone"]),
  options: {
    defaults: { start: "0:30", length: 25, fade: true, to: "android" },
    fields: [
      { key: "start", label: "Start at", type: "text", placeholder: "0:45" },
      { key: "length", label: "Length (s)", type: "slider", min: 5, max: 30, step: 1 },
      { key: "fade", label: "Fade in and out", type: "toggle" },
      {
        key: "to",
        label: "For",
        type: "segmented",
        choices: [
          ["android", "Android (MP3)"],
          ["iphone", "iPhone (M4R)"],
        ],
      },
    ],
  },
  async run(input, o, ctx) {
    const start = parseTime(o.start) ?? 0;
    const len = Math.max(5, Math.min(30, +o.length || 25));
    return done(
      await perFile(input, ctx.signal, (_f, p) => {
        const total = seconds(p);
        if (start >= total) throw new ToolError(`The song is only ${Math.floor(total)} s long.`);
        const d = Math.min(len, total - start);
        const fx = o.fade ? ["-af", `afade=t=in:d=1,afade=t=out:st=${Math.max(0, d - 2).toFixed(2)}:d=2`] : [];
        const enc =
          o.to === "iphone" ? ["-c:a", "aac", "-b:a", "192k", "-f", "ipod"] : ["-c:a", "libmp3lame", "-b:a", "192k"];
        return [
          {
            args: [
              "-ss",
              String(start),
              "-t",
              d.toFixed(3),
              "-i",
              "{in}",
              "-map",
              "0:a:0",
              ...fx,
              "-map_metadata",
              "-1",
              ...enc,
              "{out}",
            ],
            out: `{stem}-ringtone.${o.to === "iphone" ? "m4r" : "mp3"}`,
            duration: d,
          },
        ];
      }),
    );
  },
  examples: checked("25 s from 0:01 of a song", "iPhone gives an .m4r", "a start past the end is refused"),
};
export default def;
