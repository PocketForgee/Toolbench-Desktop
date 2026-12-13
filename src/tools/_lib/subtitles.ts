// SRT and WebVTT cues: read either format, write either back. Times are whole milliseconds.
import { ToolError } from "../../core/types";

export interface Cue {
  start: number;
  end: number;
  text: string;
  /** WebVTT cue settings ("line:0 align:start"); SRT has none. */
  settings: string;
}

const TIME = /^\s*((?:\d+:)?\d{1,2}:\d{2}[.,]\d{1,3})\s*-->\s*((?:\d+:)?\d{1,2}:\d{2}[.,]\d{1,3})(.*)$/;

export function isVtt(text: string) {
  return /^\uFEFF?WEBVTT/.test(text);
}

export function toMs(t: string) {
  const m = /^(?:(\d+):)?(\d{1,2}):(\d{2})[.,](\d{1,3})$/.exec(t.trim());
  if (!m) throw new ToolError(`"${t}" is not a subtitle time.`);
  const [, h = "0", min = "0", s = "0", frac = "0"] = m;
  return ((+h * 60 + +min) * 60 + +s) * 1000 + +frac.padEnd(3, "0");
}

export function stamp(ms: number, sep: "," | ".") {
  const v = Math.max(0, Math.round(ms));
  const p = (n: number, w = 2) => String(n).padStart(w, "0");
  return `${p(Math.floor(v / 3_600_000))}:${p(Math.floor(v / 60_000) % 60)}:${p(Math.floor(v / 1000) % 60)}${sep}${p(v % 1000, 3)}`;
}

/** Cues from SRT or WebVTT text. Blocks without a time line (VTT NOTE, STYLE, REGION) are skipped. */
export function readCues(text: string): Cue[] {
  const blocks = text
    .replace(/^\uFEFF/, "")
    .replace(/\r\n?/g, "\n")
    .split(/\n[ \t]*\n/);
  const cues: Cue[] = [];
  for (const block of blocks) {
    const lines = block.split("\n").filter((l, i) => i > 0 || l.trim());
    const at = lines.findIndex((l) => TIME.test(l));
    if (at < 0 || at > 1) continue;
    const [, a = "", b = "", rest = ""] = TIME.exec(lines[at] ?? "") ?? [];
    const start = toMs(a);
    const end = toMs(b);
    cues.push({
      start,
      end,
      text: lines
        .slice(at + 1)
        .join("\n")
        .trimEnd(),
      settings: rest.trim(),
    });
  }
  if (!cues.length && text.trim()) throw new ToolError("No subtitle cues found. Paste an .srt or .vtt file.");
  return cues;
}

/** SRT keeps only <b>, <i>, <u> and <font>; VTT voice, class and karaoke tags go. ASS tags like {\an8} go too. */
function srtText(t: string) {
  return t
    .replace(/<v(?:\.[^\s>]*)?\s+([^>]+)>/g, "$1: ")
    .replace(/<\/?(?:c|v|lang|ruby|rt)(?:[.\s][^>]*)?>/g, "")
    .replace(/<\d{2}:[\d:.]+>/g, "");
}

export function writeSrt(cues: Cue[]) {
  return cues
    .map((c, i) => `${i + 1}\n${stamp(c.start, ",")} --> ${stamp(c.end, ",")}\n${srtText(c.text)}`)
    .join("\n\n")
    .concat(cues.length ? "\n" : "");
}

export function writeVtt(cues: Cue[]) {
  const body = cues.map(
    (c) =>
      `${stamp(c.start, ".")} --> ${stamp(c.end, ".")}${c.settings ? " " + c.settings : ""}\n${c.text.replace(/\{\\[^}]*\}/g, "")}`,
  );
  return ["WEBVTT", ...body].join("\n\n") + "\n";
}
