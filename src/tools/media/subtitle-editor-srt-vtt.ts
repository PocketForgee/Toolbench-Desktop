import type { ToolDef } from "../../core/types";

// A studio: src/studios/SubtitleEditor.tsx.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "subtitle-editor-srt-vtt",
  name: "Subtitle Editor (SRT/VTT)",
  category: "Media",
  template: "studio",
  studio: () => import("../../studios/SubtitleEditor"),
  keywords: ["subtitle editor", "edit srt", "make subtitles", "caption editor", "vtt editor"],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Write or fix subtitles while watching the video: see each cue over the picture, set its start and end from the playhead, edit the text, and follow the sound's waveform on a timeline. Save as SRT or VTT.",
  run: async () => null,
  examples: [
    { name: "cues load from an SRT and save back the same (subtitle tests)", input: null },
    { name: "edge: a cue without text can't be saved", input: null },
    { name: "invalid: a file with no cues says so", input: null },
  ],
};
export default def;
