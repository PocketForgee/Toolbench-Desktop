import { ToolError, type ToolDef } from "../../core/types";
import { isVtt, readCues, toMs, writeSrt, writeVtt } from "../_lib/subtitles";

type Opt = { shift: string; from: string; fps: string };

/** Frame-rate fixes: subtitles timed for one rate, played at another. */
const RATES: Record<string, number> = {
  none: 1,
  "23.976-25": 23.976 / 25,
  "25-23.976": 25 / 23.976,
  "24-25": 24 / 25,
  "25-24": 25 / 24,
  "29.97-25": 29.97 / 25,
  "25-29.97": 25 / 29.97,
};

const def: ToolDef<string, string, Opt> = {
  id: "subtitle-time-shifter",
  name: "Subtitle Time Shifter",
  category: "Media",
  template: "text",
  keywords: [
    "subtitle delay",
    "sync subtitles",
    "shift srt",
    "subtitles out of sync",
    "fix subtitle timing",
    "frame rate",
  ],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Fix subtitles that come too early or too late: move every cue by a number of seconds, or only the cues after a point (for a file cut from a longer cut). Subtitles that drift more and more were made for another frame rate; pick the rates to stretch them back. SRT stays SRT, VTT stays VTT.",
  options: {
    defaults: { shift: "0", from: "", fps: "none" },
    fields: [
      { key: "shift", label: "Move by seconds (minus is earlier)", type: "text", placeholder: "2.5 or -1.2" },
      { key: "from", label: "Only cues from this time", type: "text", placeholder: "00:12:30 (empty: all)" },
      {
        key: "fps",
        label: "Frame rate fix",
        type: "select",
        choices: [
          ["none", "None"],
          ["23.976-25", "23.976 → 25"],
          ["25-23.976", "25 → 23.976"],
          ["24-25", "24 → 25"],
          ["25-24", "25 → 24"],
          ["29.97-25", "29.97 → 25"],
          ["25-29.97", "25 → 29.97"],
        ],
      },
    ],
  },
  async run(text, o) {
    if (!text.trim()) return "";
    const shift = Number(
      String(o.shift ?? "0")
        .replace(",", ".")
        .replace(/^\+/, "")
        .trim() || 0,
    );
    if (!Number.isFinite(shift)) throw new ToolError("Type the shift in seconds, like 2.5 or -1.2.");
    const fromText = String(o.from ?? "").trim();
    const from = fromText ? toMs(/[.,]\d+$/.test(fromText) ? fromText : fromText + ".000") : 0;
    const rate = RATES[o.fps] ?? 1;
    const move = (t: number) => (t >= from ? t * rate + shift * 1000 : t);
    // Cues pushed wholly before 0:00 can't be shown, so they go.
    const cues = readCues(text)
      .map((c) => (c.start >= from ? { ...c, start: move(c.start), end: move(c.end) } : c))
      .filter((c) => c.end > 0)
      .map((c) => ({ ...c, start: Math.max(0, c.start) }));
    return isVtt(text) ? writeVtt(cues) : writeSrt(cues);
  },
  saveName: (out) => (isVtt(out) ? "subtitles.vtt" : "subtitles.srt"),
  examples: [
    {
      name: "two seconds later",
      input: "1\n00:00:01,000 --> 00:00:02,000\nHi",
      opts: { shift: "+2" },
      expect: "1\n00:00:03,000 --> 00:00:04,000\nHi\n",
    },
    {
      name: "earlier, from a point, VTT kept",
      input: "WEBVTT\n\n00:00:05.000 --> 00:00:06.000\nA\n\n00:01:00.000 --> 00:01:02.000\nB",
      opts: { shift: "-1.5", from: "00:00:30" },
      expect: "WEBVTT\n\n00:00:05.000 --> 00:00:06.000\nA\n\n00:00:58.500 --> 00:01:00.500\nB\n",
    },
    {
      name: "edge: a cue moved before zero is dropped",
      input: "1\n00:00:00,500 --> 00:00:01,000\nGone\n\n2\n00:00:03,000 --> 00:00:04,000\nKept",
      opts: { shift: "-2" },
      expect: "1\n00:00:01,000 --> 00:00:02,000\nKept\n",
    },
    {
      name: "invalid: shift is not a number",
      input: "1\n00:00:01,000 --> 00:00:02,000\nHi",
      opts: { shift: "soon" },
      error: "seconds",
    },
  ],
};
export default def;
