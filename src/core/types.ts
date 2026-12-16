// The tool contract (build-plan/00-RULES.md §4). Every tool is data: one ToolDef file.

export type IO =
  "none" | "text" | "number" | "json" | "csv" | "image[]" | "pdf" | "pdf[]" | "file[]" | "audio" | "video" | "archive";

export type Category =
  | "Images"
  | "PDF"
  | "Data"
  | "Developer"
  | "Text & writing"
  | "Media"
  | "Files"
  | "Design"
  | "Utilities"
  | "Finance"
  | "Business"
  | "Security"
  | "Social"
  | "Health"
  | "Student"
  | "Math"
  | "Productivity"
  | "Home & DIY"
  | "Kitchen"
  | "Travel"
  | "Device";

export type Platform = "android" | "windows";
export type Region = "IN" | "US" | "UK";
export type TemplateName =
  "text" | "calculator" | "converter" | "generator" | "file" | "tracker" | "studio" | "inspect";

/** One row of src/core/catalog.json. */
export interface CatalogTool {
  /** From the built ToolDef; absent until the tool is built. */
  keywords?: string[];
  id: string;
  name: string;
  category: Category;
  template: TemplateName;
  region: Region | null;
  platforms: Platform[];
  online: boolean;
  source?: "parity" | "new";
}

/** Options a template renders. Keys match the tool's Opt type. */
/** `when` hides a field that does not apply to the current options (e.g. quality for lossless PNG). */
export type OptionField = { when?: (opts: Record<string, unknown>) => boolean } & (
  | { key: string; label: string; type: "slider"; min: number; max: number; step?: number; ends?: [string, string] }
  | { key: string; label: string; type: "segmented" | "chips"; choices: [value: string | number, label: string][] }
  | { key: string; label: string; type: "toggle"; hint?: string }
  | { key: string; label: string; type: "number"; min?: number; max?: number; step?: number; unit?: string }
  | { key: string; label: string; type: "select"; choices: [value: string, label: string][] }
  | {
      key: string;
      label: string;
      type: "text";
      placeholder?: string;
      hint?: string;
      multiline?: boolean;
      secret?: boolean;
    }
  /** Any CSS colour as text, with a native picker beside it. */
  | { key: string; label: string; type: "color" }
  /** Native pickers. Values are text: "2026-12-12", "09:30", "2026-12-12T09:30". */
  | { key: string; label: string; type: "date" | "time" | "datetime" }
);

export type OptionSchema<Opt> = { fields: OptionField[]; defaults: Opt };

export interface RunContext {
  signal: AbortSignal;
  progress(p: number, note?: string): void;
  engine: EngineCall;
}
export type EngineCall = <T>(command: string, args?: Record<string, unknown>) => Promise<T>;

export interface Example<I, O, Opt> {
  name: string;
  input: I;
  opts?: Partial<Opt>;
  /** Expected output, or a predicate for outputs that are random or approximate. */
  expect?: O | ((out: O) => boolean);
  /** For invalid input: the message must contain this text. */
  error?: string;
  /** Online tools: canned answers by URL part, so tests never touch the network. */
  fetch?: Record<string, unknown>;
}

export interface ToolDef<I = unknown, O = unknown, Opt = Record<string, unknown>> {
  id: string;
  name: string;
  category: Category;
  template: TemplateName;
  keywords: string[];
  io: { in: IO; out: IO };
  options?: OptionSchema<Opt>;
  platforms: Platform[];
  online?: boolean;
  region?: Region;
  /** Always run off the main thread with a time limit (user regexes can backtrack for ever). */
  worker?: boolean;
  run(input: I, opts: Opt, ctx: RunContext): Promise<O>;
  /** Generator and calculator: swatches or samples drawn from the result (design tools). */
  preview?(out: O, opts: Opt, input: I): PreviewBox[];
  examples: Example<I, O, Opt>[];
  about: string;
  /** Online text tools: run only when this button is tapped ("Look up", "Send"), never as you type. */
  action?: string;
  /** Text tools: the input is a secret (a password), so it is masked and never kept. */
  secret?: boolean;
  /** The result is an SVG picture: offer Save PNG (at `scale`) and Save SVG. */
  image?: { name: string; scale?: number };
  /** Generators whose text is a file (an .ics, a .vcf): offer Save with this name and type. */
  save?: { name: string; mime: string };
  /** Text tools: more file types Open file offers (a .gpx is often marked application/octet-stream). */
  opens?: string[];
  /** Text tools whose result is a file of its own type (.srt, .vtt): the name to save it under. */
  saveName?(out: O): string;
  /** Generators that make documents: the pages to save as PDF (one file each), laid out by the engine. */
  pdf?(out: O, opts: Opt): import("./pdfdoc").PdfDoc[];
  /** Studio tools: their own screen, loaded when opened. */
  studio?: () => Promise<{
    default: import("react").ComponentType<{ def: ToolDef<unknown, unknown, Record<string, unknown>> }>;
  }>;
  /** Template data that is not an option. Converter: the unit groups. */
  converter?: { groups: Record<string, { label: string; units: [id: string, label: string][] }> };
  /** File tools: what they accept and how the screen talks about it. */
  file?: FileSpec;
  /** Image and video file tools: what the preview window draws over the first picture. */
  stage?: StageSpec<Opt>;
  /** Video tools: what the timeline under the player edits, in seconds. */
  timeline?: TimelineSpec<Opt>;
  /** Inspect tools: one picked file, read in the web view, shown as text or figures. */
  inspect?: { accept: string[]; exts: string[]; hint: string };
  /** Tracker: what one series is and how a day is recorded. */
  tracker?: { kind: "check" | "number"; series: string; add: string; unit?: string; days: number };
  /** Log studios (src/studios/kit/LogStudio.tsx): dated records with fields, a chart and a summary. */
  log?: LogSpec;
}

export interface LogField {
  key: string;
  label: string;
  type: "number" | "text" | "select" | "toggle";
  unit?: string;
  choices?: [string, string][];
  min?: number;
  max?: number;
  step?: number;
  required?: boolean;
  placeholder?: string;
}
export type LogRecord = { id: number; at: number; data: Record<string, string | number | boolean> };
export interface LogSpec {
  /** One record, as people say it: "reading", "workout", "payment". */
  noun: string;
  fields: LogField[];
  /** Numeric fields drawn as lines over time. */
  chart?: { keys: string[]; unit?: string };
  /** Lines above the list ("Average", "This month"…), from every record. */
  summary?(recs: LogRecord[], now: number): [string, string][];
  /** One line describing a record in the list. */
  line?(r: LogRecord): string;
  /** A note for each record that needs attention, e.g. "High" for a blood pressure reading. */
  flag?(r: LogRecord): string | null;
  /** Health and money logs: say once that nothing leaves the phone and this isn't advice. */
  note?: string;
  /** Values worked out from the form before saving (a reading in one unit for the chart). */
  derive?(data: LogRecord["data"]): LogRecord["data"];
}

export interface FileSpec {
  /** Picker types, like ["image/*"]. Empty: any file. */
  accept: string[];
  /** Accepted extensions, lower case. Empty: any. */
  exts: string[];
  /** "Not a photo. Pick JPG, PNG or WebP." */
  reject: string;
  noun: [one: string, many: string];
  verb: [doing: string, done: string];
  /** Drop area text and its hand-written note. */
  hint: string;
  hand: string;
  /** Read each file for a thumbnail and its pixel size. */
  thumbs?: boolean;
  /** Show a live size estimate before running. */
  estimate?: boolean;
  /** All inputs make one output (ZIP), rather than one output each. */
  many?: boolean;
  /** The order of the files matters (merging): rows get a move-up button. */
  ordered?: boolean;
}

/** A file a tool can read: picked or shared (content URI), or made by an earlier tool (app-cache path). */
export interface FileRef {
  name: string;
  size: number;
  mime: string;
  uri?: string;
  path?: string;
}
export interface FileProgress {
  index: number;
  done: number;
  total: number;
  error: string | null;
}
export interface FileJob {
  files: FileRef[];
  onFile?(p: FileProgress): void;
}
/** A box on a picture, in fractions of its width and height (0–1). */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The preview window of an image or video tool. `aspect` is the picture's width / height. */
export interface StageSpec<Opt> {
  /** The box the tool will use (crop, blur, redact), or null for none. */
  box?(o: Opt, aspect: number): Rect | null;
  /** With this, the box can be dragged and resized; it returns the options for the new box. */
  set?(o: Opt, r: Rect, aspect: number): Opt;
  /** A shape the box must keep, as width / height in pixels; null or absent for any shape. */
  ratio?(o: Opt): number | null;
  /** Draw the box as a circle. */
  round?: boolean;
  /** A turn and flips to show on the picture. */
  turn?(o: Opt): { deg: number; h?: boolean; v?: boolean };
}

/** The parts of a video tool's options the timeline shows and drags. Each getter returns seconds. */
export interface TimelineSpec<Opt> {
  /** The kept part: start, and end or null for "to the end". */
  range?(o: Opt): [number, number | null];
  /** `end` is at most `dur`, the video's length; a tool may store an end at `dur` as "to the end". */
  setRange?(o: Opt, start: number, end: number, dur: number): Opt;
  /** Longest the range may be, in seconds (a GIF). */
  maxLength?: number;
  /** Times to cut at (split). */
  cuts?(o: Opt): number[];
  setCuts?(o: Opt, cuts: number[]): Opt;
  /** One moment (a thumbnail's frame). */
  point?(o: Opt): number | null;
  setPoint?(o: Opt, t: number): Opt;
}

export interface FileResult {
  outputs: (FileRef & { index: number; path: string })[];
  /** [input index, message] for inputs that failed; the rest finished. */
  errors: [number, string][];
  /** Text the job found rather than made (a hidden message); shown with Copy. */
  text?: string;
}

/** One sample box: CSS for the box (camelCase keys), an optional caption, text inside, and a backdrop behind it. */
export interface PreviewBox {
  style: Record<string, string>;
  label?: string;
  text?: string;
  backdrop?: Record<string, string>;
  /** An HTML page shown in a sandboxed frame: no script, no same-origin access. */
  doc?: string;
  /** An image URL (data: or blob:), shown with <img> so SVG script can't run. */
  src?: string;
  /** Tapping the box copies this. */
  copy?: string;
}

/** A picked file an inspect tool reads in pieces, so a 4 GB download never sits in memory at once. */
export interface ByteFile {
  name: string;
  size: number;
  read(offset: number, length: number): Promise<Uint8Array>;
}

/** Text tools may return text, or figures shown as a grid. */
export interface Stat {
  label: string;
  value: string;
}
/** Calculator output: one headline figure, supporting rows, an optional table. */
export interface CalcResult {
  primary: { label: string; value: string };
  rows?: [label: string, value: string][];
  table?: { caption: string; head: string[]; rows: string[][] };
  /** A line under the result: the formula used, a caveat. */
  note?: string;
}

/** A user-facing error: the message is shown inline as is. */
export class ToolError extends Error {}
