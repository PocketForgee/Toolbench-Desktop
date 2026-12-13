import { type ToolDef } from "../../core/types";
import { isVtt, readCues, writeSrt, writeVtt } from "../_lib/subtitles";

type Opt = { to: "auto" | "srt" | "vtt" };

const def: ToolDef<string, string, Opt> = {
  id: "srt-vtt-converter",
  name: "SRT ↔ VTT Converter",
  category: "Media",
  template: "text",
  keywords: ["srt to vtt", "vtt to srt", "webvtt", "subtitle converter", "caption format", "html5 video subtitles"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Turn SRT subtitles into WebVTT for web video players, or WebVTT back into SRT for desktop players and editors. Times, line breaks and bold/italic stay. Cue positions exist only in VTT, so they are dropped going to SRT.",
  options: {
    defaults: { to: "auto" },
    fields: [
      {
        key: "to",
        label: "Make",
        type: "segmented",
        choices: [
          ["auto", "The other one"],
          ["vtt", "VTT"],
          ["srt", "SRT"],
        ],
      },
    ],
  },
  async run(text, o) {
    if (!text.trim()) return "";
    const cues = readCues(text);
    const vtt = o.to === "auto" ? !isVtt(text) : o.to === "vtt";
    return vtt ? writeVtt(cues) : writeSrt(cues);
  },
  saveName: (out) => (isVtt(out) ? "subtitles.vtt" : "subtitles.srt"),
  examples: [
    {
      name: "SRT to VTT",
      input: "1\n00:00:01,000 --> 00:00:03,500\nHello <i>there</i>\n\n2\n00:00:04,000 --> 00:00:05,000\nBye",
      opts: {},
      expect: "WEBVTT\n\n00:00:01.000 --> 00:00:03.500\nHello <i>there</i>\n\n00:00:04.000 --> 00:00:05.000\nBye\n",
    },
    {
      name: "VTT to SRT: short times, settings and voice tags",
      input: "WEBVTT\n\nNOTE made by hand\n\nintro\n01:02.5 --> 01:04.25 line:0\n<v Ana>Hi\nsecond line",
      opts: {},
      expect: "1\n00:01:02,500 --> 00:01:04,250\nAna: Hi\nsecond line\n",
    },
    { name: "invalid: not subtitles", input: "just some words", opts: {}, error: "No subtitle cues" },
  ],
};
export default def;
