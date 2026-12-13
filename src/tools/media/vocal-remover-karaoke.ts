import { ToolError, type FileJob, type FileResult, type ToolDef } from "../../core/types";
import { FORMAT_FIELD, audioFiles, audioJob, audioStream, checked, done, perFile } from "../_lib/media";

type Opt = { keepBass: boolean; format: string };

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "vocal-remover-karaoke",
  name: "Vocal Remover (karaoke)",
  category: "Media",
  template: "file",
  keywords: ["remove vocals", "karaoke track", "instrumental", "minus one", "sing along"],
  io: { in: "audio", out: "audio" },
  platforms: ["windows", "android"],
  about:
    "Make a rough karaoke track by cancelling what sits in the middle of a stereo mix, which is usually the lead voice. It's the classic phase trick, not AI: reverb and backing vocals often remain, and it can't work on mono songs.",
  file: audioFiles(["Removing vocals", "Remove vocals"], true),
  options: {
    defaults: { keepBass: true, format: "same" },
    fields: [{ key: "keepBass", label: "Keep the bass and drums' low end", type: "toggle" }, FORMAT_FIELD],
  },
  async run(input, o, ctx) {
    return done(
      await perFile(input, ctx.signal, (f, p) => {
        if ((audioStream(p)?.channels ?? 0) < 2)
          throw new ToolError("This song is mono: the voice can't be told apart from the music.");
        // Centre = L+R; the sides (L−R) keep what was panned. Bass is usually centred too, so it's added back below 150 Hz.
        const fx = o.keepBass
          ? [
              "asplit[a][b]",
              "[a]pan=stereo|c0=c0-c1|c1=c1-c0[side]",
              "[b]lowpass=f=150,pan=stereo|c0=0.5*c0+0.5*c1|c1=0.5*c0+0.5*c1[low]",
              "[side][low]amix=inputs=2:normalize=0",
            ]
          : ["pan=stereo|c0=c0-c1|c1=c1-c0"];
        const job = audioJob(f, o.format, "karaoke", []);
        const at = job.args.indexOf("-map");
        job.args.splice(at, 2, "-filter_complex", `[0:a:0]${fx.join(";")}[out]`, "-map", "[out]");
        return [job];
      }),
    );
  },
  examples: checked(
    "a centred voice cancels, panned guitars stay",
    "the low end is added back so it doesn't sound thin",
    "a mono song is refused with why",
  ),
};
export default def;
