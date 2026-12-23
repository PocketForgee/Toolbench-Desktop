// The right-click menu in File Explorer (Windows): which tools a file type is offered, and how each one runs from
// there. The ToolDefs say what a tool reads; the tables here add only what they can't. tests/explorer.test.ts writes
// the menu file the Explorer extension reads (crates/explorer-menu/menu.tsv) and fails when a new tool isn't sorted.
import type { ToolDef } from "./types";

type Def = ToolDef<never, never, never>;
/** run: straight away with the defaults. ask: a few settings first. app: opens in Toolbench with the file loaded. */
export type Flow = "run" | "ask" | "app";

const words = (s: string) => s.trim().split(/\s+/);
/** "a: x y; b: z" as a map. */
const table = (s: string) =>
  new Map(
    s
      .split(";")
      .filter((l) => l.trim())
      .map((l) => [l.slice(0, l.indexOf(":")).trim(), l.slice(l.indexOf(":") + 1).trim()] as const),
  );

const PICTURE = "jpg jpeg png webp gif bmp ico tif tiff";
const SCRIPT = "js mjs cjs";
/** Programs and settings files, which no other tool opens. */
const CODE = "py java c cpp h cs go rs rb php sh ps1 bat swift kt vue lua r toml ini";

/** Studios that open a file, and the types they open. */
const STUDIOS = table(`
  image-viewer: ${PICTURE}; photo-editor: ${PICTURE}; screenshot-annotator-arrows-numbered-steps: ${PICTURE};
  qr-code-scanner: jpg jpeg png webp gif bmp; document-scanner-camera-pdf: jpg jpeg png webp;
  pdf-viewer: pdf; pdf-editor: pdf; pdf-annotator: pdf; sign-pdf: pdf; page-organizer: pdf; pdf-studio: pdf;
  pdf-form-filler: pdf; pdf-form-builder: pdf; pdf-presentation-mode: pdf;
  csv-studio: csv tsv; excel-viewer: xlsx xlsm xls xlsb ods; parquet-viewer: parquet; json-studio: json;
  docx-viewer: docx; pptx-viewer: pptx; comic-reader-cbz-cbr-cb7: cbz cbr cb7 cbt; epub-reader: epub;
  subtitle-editor-srt-vtt: srt vtt`);

/** Text tools that suit a kind of file: its extensions, then > and the type of the result. "same" keeps the file's
    own type, "a?b" is a when the result is JSON or else b, and no > means the result is only shown. */
const TEXTS = table(`
  column-merger: csv tsv > csv; column-splitter: csv tsv > csv; csv-analyzer: csv tsv; csv-charts: csv tsv;
  csv-cleaner: csv tsv > csv; csv-column-editor: csv tsv > csv; csv-delimiter-converter: csv tsv > csv;
  csv-formatter: csv tsv; csv-join-vlookup: csv tsv; csv-to-json: csv tsv > json; csv-to-sql-insert: csv tsv > sql;
  csv-to-tsv: csv > tsv; csv-validator: csv tsv; data-anonymizer-mask-pii: csv tsv > csv;
  duplicate-row-finder: csv tsv > csv; fuzzy-match-and-dedupe: csv tsv > csv; missing-value-analyzer: csv tsv;
  pivot-table: csv tsv > csv; sample-and-shuffle-rows: csv tsv > csv; sort-and-filter-data: csv tsv > csv;
  tsv-to-csv: tsv > csv; ics-to-csv: ics > csv; vcard-vcf-csv: vcf > csv; xml-to-csv: xml > csv;
  json-diff: json; json-flatten: json > json; json-formatter: json > json; json-minifier: json > json;
  json-schema-generator: json > json; json-sort-keys: json > json; json-to-csv: json > csv;
  json-to-sql-insert: json > sql; json-to-typescript: json > ts; json-unflatten: json > json; json-validator: json;
  json-viewer: json; jsonpath-tester: json; json-schema-validator: json; json-to-c-class: json > cs;
  json-to-go-struct: json > go; json-to-java-pojo: json > java; json-to-kotlin-data-class: json > kt;
  json-to-python-pydantic: json > py; json-to-rust-serde: json > rs; json-to-swift-codable: json > swift;
  json-to-zod-schema: json > ts; yaml-json: yaml yml json > json?yaml; toml-json: toml json > json?toml;
  code-to-image: ${CODE} ${SCRIPT} ts tsx css scss less html htm json xml sql yaml yml; json-escape: json > txt;
  json-xml: json xml > json?xml; ndjson-json-lines-converter: ndjson jsonl json > json?ndjson;
  svg-inspector: svg; svg-optimizer: svg > svg; svg-viewer: svg; svg-to-jsx: svg > jsx;
  css-formatter: css scss less > same; css-minifier: css > same; html-formatter: html htm > same;
  html-minifier: html htm > same; html-to-markdown: html htm > md; strip-html-tags: html htm > txt;
  javascript-beautifier: ${SCRIPT} > same; javascript-minifier: ${SCRIPT} > same;
  typescript-to-javascript: ts tsx > js; sql-formatter: sql > same; sql-minifier: sql > same;
  sql-to-er-diagram: sql; xml-formatter: xml > same; xml-validator: xml; yaml-formatter: yaml yml > same;
  graphql-formatter: graphql gql > same; env-validator-and-diff: env; openapi-swagger-viewer: yaml yml json;
  certificate-pem-and-csr-tool: pem crt csr; bibtex-formatter: bib > same; email-header-analyzer: eml;
  srt-vtt-converter: srt vtt > vtt; subtitle-time-shifter: srt vtt > same; gpx-kml-track-tools: gpx kml geojson > gpx;
  markdown-formatter: md markdown > same; markdown-preview: md markdown; markdown-to-html: md markdown > html;
  markdown-toc-generator: md markdown; markdown-link-extractor: md markdown;
  word-counter: txt md; character-counter: txt md; line-counter: txt log ${CODE}; paragraph-counter: txt md;
  sentence-counter: txt md; word-frequency-counter: txt md; text-analyzer: txt md; reading-time: txt md;
  readability-score-flesch: txt md; keyword-density-checker: txt md; keyword-extractor: txt md;
  extractive-summarizer: txt md; passive-voice-and-adverb-finder: txt md; duplicate-word-finder: txt md;
  repeated-phrase-finder: txt md; invisible-character-detector: txt md; spell-checker-offline-dictionaries: txt md;
  text-diff: txt md log ${CODE}; regex-tester: txt log ${CODE}; hash-generator: txt;
  extract-emails: txt md log; extract-numbers: txt md log; extract-phone-numbers: txt md log; extract-urls: txt md log;
  extract-hashtags: txt md; extract-mentions: txt md; find-and-replace: txt md log ${CODE} > same; line-numbers: txt log > same;
  remove-duplicate-lines: txt log > same; remove-empty-lines: txt log > same; remove-extra-spaces: txt md > same;
  trim-whitespace: txt md log ${CODE} > same; reverse-lines: txt log > same; shuffle-lines: txt > same;
  sort-lines: txt log > same; smart-quotes-to-straight: txt md > same; text-cleaner: txt md > same;
  text-redactor: txt md log > same; line-endings-and-tabs-converter: txt md log ${CODE} > same; lowercase: txt > same;
  uppercase: txt > same; title-case: txt > same; sentence-case: txt > same; encrypt-text: txt > txt;
  decrypt-text: txt > txt; case-converter: txt; base64-encoder: txt > txt; base64-decoder: txt > txt;
  hex-encoder: txt > txt; hex-decoder: txt > txt; html-encoder: txt > txt; html-decoder: txt > txt;
  url-encoder: txt > txt; url-decoder: txt > txt; caption-formatter: txt; whitespace-visualizer: txt ${CODE}`);

/** Types a tool takes that its ToolDef leaves open. */
const EXTS = table(`
  google-takeout-photo-fixer: jpg jpeg png heic mp4 json; csv-to-excel: csv tsv; merge-csv-files: csv tsv;
  split-csv-file: csv tsv; query-csv-with-sql: csv tsv; markdown-to-pdf: md markdown mdown mkd`);

const SOUND = "mp3 m4a aac wav ogg oga opus flac amr";
/** Types a tool takes only beside its main ones (the cover for a song), so a file of these alone isn't offered it. */
const BESIDE = table(`
  google-takeout-photo-fixer: mp4 json; id3-tag-and-album-art-editor: ${PICTURE}; audio-visualizer-video: ${PICTURE};
  video-watermark: ${PICTURE}; add-music-to-video: ${SOUND}; photo-slideshow-maker: ${SOUND};
  pdf-mail-merge-csv-pdfs: csv tsv txt`);
const beside = (id: string, ext: string) => words(BESIDE.get(id) ?? "").includes(ext);

/** Tools that need more than one file. A single one opens the small window with "Add files". */
const PAIRS = new Set(
  words(`merge-csv-files duplicate-file-finder file-compare collage-maker gif-maker image-combiner image-compare
  photo-mosaic similar-photo-finder stitch-images-side-by-side stitch-screenshots-vertical add-music-to-video
  audio-joiner burn-subtitles-into-video images-to-gif merge-videos photo-slideshow-maker add-letterhead-overlay-pdf
  compare-pdfs merge-front-and-back-scans merge-pdf pdf-mail-merge-csv-pdfs google-takeout-photo-fixer
  audio-visualizer-video sprite-sheet-generator`),
);
/** Of those, the ones a single file still works in. */
const ALONE = new Set(words("audio-visualizer-video sprite-sheet-generator"));

/** Settings to ask for first; * asks for all of them. A tool that isn't here runs with its defaults. */
const ASK = table(`
  query-csv-with-sql: query; split-csv-file: *; font-converter-ttf-otf-woff-woff2: to; batch-rename: *;
  decrypt-file: *; encrypt-file: *; encrypted-zip-aes: *; file-splitter-and-joiner: *; add-border-and-frame: *;
  add-caption-to-image: *; add-text-to-image: *; batch-converter: to; image-converter: to;
  batch-crop-to-ratio: ratio focus; batch-exif-date-editor: *; batch-image-processor: *; batch-resize: side;
  batch-rotate: deg; batch-watermark: text anchor tile; image-watermark: text anchor tile; blur-and-redact: how;
  browser-mockup: label dark; color-replace: from to tolerance; colorize-image: color amount;
  compress-image-to-target-size-20-50-100-kb: kb; exam-form-photo-and-signature-resizer: preset w h kb;
  favicon-generator: name color; image-cropper: *; image-dpi-changer: dpi; image-effects: effect;
  image-filters: filter; image-flipper: dir; image-perspective-fix: *; image-resizer: mode width height percent;
  image-rotator: deg fine; image-splitter: rows cols; lut-color-grade-cube: look cube amount;
  macos-window-frame: label dark; meme-generator: top bottom; passport-and-id-photo-maker-print-sheet: *;
  photo-print-layout-4x6-a4-sheets: *; pixelate: *; remove-watermark-from-image: *; remove-solid-background: color tolerance;
  rotate-flip-and-crop-batch: deg flip ratio; screenshot-studio: kind label bg; tiff-converter: to; hue-shift: deg;
  color-blindness-simulator: kind; duotone-effect: dark light; pdf-to-images: format dpi pages;
  add-text-and-titles-to-video: *; audio-converter-mp3-m4a-ogg-flac: to quality; audio-equalizer: preset;
  audio-splitter: by every parts at; audio-trimmer: start end; change-audio-speed: speed pitch;
  change-audio-volume: db; change-tempo-keep-pitch: from to; change-video-speed: speed sound;
  compress-video-to-target-size: mb; crop-video: ratio; id3-tag-and-album-art-editor: *; pitch-shifter: semitones;
  resize-video: height; ringtone-maker: start length; rotate-flip-video: turn flip; split-video: *; stereo-mono: to;
  trim-video: *; video-color-and-brightness: *; video-converter-webm-mp4: to; video-thumbnail-maker: *;
  video-to-gif: *; video-watermark: *; add-date-to-pdf: date label at; add-margins-to-pdf: *; add-watermark: text at;
  bates-numbering: prefix start digits; change-pdf-password: *; crop-pdf: *; delete-pages: *; duplicate-pages: *;
  extract-odd-or-even-pages: *; extract-pages: *; insert-pages-blank-or-from-pdf: *; n-up-pdf-pages-per-sheet: per;
  pdf-bookmarks-editor: *; pdf-header-and-footer: header footer; pdf-metadata: *; pdf-screenshot: page; protect-pdf: *;
  redact-pdf-secure: *; remove-pages-by-range: *; remove-pdf-watermark: *; reorder-pages: *; resize-pdf-pages: *;
  restrict-pdf-permissions: *; rotate-pages: *; search-across-pdfs: *; split-pdf-by-bookmarks-or-size: *; split-pdf: *;
  unlock-pdf: *; steganography-hide-text-in-image: *; social-image-resizer: size width height mode;
  column-merger: *; column-splitter: *; csv-column-editor: *; csv-delimiter-converter: *; data-anonymizer-mask-pii: *;
  fuzzy-match-and-dedupe: *; pivot-table: *; sample-and-shuffle-rows: *; sort-and-filter-data: *; jsonpath-tester: *;
  subtitle-time-shifter: *; gpx-kml-track-tools: *; find-and-replace: *; text-redactor: *; encrypt-text: *;
  decrypt-text: *; line-endings-and-tabs-converter: *`);

/** Text tools that compare, draw or are typed into: they need the whole screen. */
const IN_APP = new Set(
  words(`csv-charts csv-join-vlookup json-diff json-schema-validator json-viewer svg-viewer sql-to-er-diagram
  markdown-preview text-diff regex-tester spell-checker-offline-dictionaries env-validator-and-diff
  openapi-swagger-viewer code-to-image`),
);

export const extOf = (name: string) => /\.([^.\\/]+)$/.exec(name)?.[1]?.toLowerCase() ?? "";

/** The extensions a tool is offered for, "any" for tools that take every file, or null when it takes none. */
export function extsFor(d: Def): string[] | "any" | null {
  const own = EXTS.get(d.id) ?? STUDIOS.get(d.id) ?? TEXTS.get(d.id)?.split(">")[0];
  if (own) return words(own);
  const spec = d.template === "file" ? d.file!.exts : d.template === "inspect" ? d.inspect!.exts : null;
  return spec && (spec.length ? spec : "any");
}

export function flowOf(d: Pick<Def, "id" | "template" | "online" | "action">): Flow {
  if (d.template === "studio" || d.online || d.action || IN_APP.has(d.id)) return "app";
  return ASK.has(d.id) ? "ask" : "run";
}

/** The options to show before running; null for all of them. */
export function asked(id: string): string[] | null {
  const a = ASK.get(id);
  return !a || a === "*" ? null : words(a);
}

/** Fewest files the tool makes sense with. */
export const leastFiles = (id: string) => (PAIRS.has(id) && !ALONE.has(id) ? 2 : 1);

/** Studios and inspectors read one file; the rest take a whole selection. */
export const takesMany = (d: Pick<Def, "template" | "id">, flow: Flow) =>
  d.template === "file" || (d.template === "text" && flow !== "app") || d.id === "image-viewer";

/** The type to save a text result under, or null to only show it. */
export function textExt(id: string, from: string, out: string): string | null {
  const to = TEXTS.get(id)?.split(">")[1]?.trim();
  if (!to) return null;
  if (to === "same") return from || "txt";
  const [json, other] = to.split("?") as [string, string?];
  if (!other) return json;
  try {
    JSON.parse(out);
    return json;
  } catch {
    return other;
  }
}

/** "data.json" formatted is "data-formatted.json"; a result of another type just changes the ending. */
export function textName(id: string, file: string, out: string, saveName?: string): string | null {
  const from = extOf(file);
  const to = saveName ? extOf(saveName) || textExt(id, from, out) : textExt(id, from, out);
  if (!to) return null;
  const stem = from ? file.slice(0, -from.length - 1) : file;
  if (to !== from) return `${stem}.${to}`;
  const how = /format|beautif/.test(id)
    ? "formatted"
    : /minif|optimi/.test(id)
      ? "minified"
      : /clean|trim|remove|duplicate|dedupe/.test(id)
        ? "cleaned"
        : /sort/.test(id)
          ? "sorted"
          : "edited";
  return `${stem}-${how}.${to}`;
}

/** An output that would carry an input's own name gets the tool's, so the two can be told apart. */
export function besideName(name: string, inputs: string[], tool: string): string {
  if (!inputs.some((i) => i.toLowerCase() === name.toLowerCase())) return name;
  const dot = name.lastIndexOf(".");
  const [stem, end] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ""];
  return `${stem} (${tool.replace(/\s*\(.*\)\s*$/, "").replace(/[\\/:*?"<>|]/g, " ")})${end}`;
}

/** Many files from one (a ZIP's contents, a PDF's pages) go into a folder of their own. */
export const wantsFolder = (id: string, made: string[], inputs: number) =>
  made.length > 1 && (/extractor$/.test(id) || made.length > Math.max(3, inputs) || made.some((n) => /[\\/]/.test(n)));

// ---------- the menu ----------

/** The tools people reach for first. The first eight that take the file sit at the top of the menu. */
const COMMON = words(`
  heic-to-jpg webp-to-jpg avif-to-jpg raw-photo-converter image-compressor png-to-jpg jpg-to-png image-resizer
  image-converter image-cropper images-to-pdf remove-metadata photo-editor svg-to-png svg-optimizer
  gif-compressor gif-to-mp4
  merge-pdf compress-pdf split-pdf pdf-to-jpg pdf-to-word protect-pdf unlock-pdf pdf-editor sign-pdf
  word-to-pdf powerpoint-to-pdf excel-to-pdf docx-viewer pptx-viewer epub-to-pdf epub-reader
  json-formatter json-studio json-to-csv json-minifier json-validator
  excel-viewer excel-to-csv excel-json csv-studio csv-to-excel csv-to-json csv-cleaner merge-csv-files
  zip-extractor rar-extractor 7z-extractor tar-gz-extractor archive-browser comic-reader-cbz-cbr-cb7
  compress-video trim-video video-converter-webm-mp4 video-to-mp3 video-to-gif merge-videos remove-audio-from-video
  audio-converter-mp3-m4a-ogg-flac audio-trimmer normalize-audio audio-joiner change-audio-volume
  text-to-pdf markdown-to-pdf markdown-to-html html-to-pdf word-counter find-and-replace text-cleaner
  subtitle-editor-srt-vtt srt-vtt-converter xml-formatter yaml-json sql-formatter css-minifier javascript-minifier
  font-glyph-viewer font-converter-ttf-otf-woff-woff2 psd-viewer-and-layer-export email-file-viewer-eml-msg-mbox
  zip-creator encrypt-file file-hash-checksum`);
const TOP = 8;

const PICTURES: [RegExp, string][] = [
  [/compress|resiz|optimi|dpi|exam-form/, "Compress and resize"],
  [
    /collage|combin|stitch|contact|print|mosaic|sprite|gif-maker|images-to|slideshow|similar|compare/,
    "Combine and print",
  ],
  [/-to-(?!ratio)|convert|avif|extract|raw-|psd|icon|motion/, "Convert"],
  [/crop|rotat|flip|split|corner|perspective/, "Crop, rotate and split"],
  [/text|caption|watermark|meme|stamp|mockup|frame|border|screenshot|annotat/, "Text, frames and mockups"],
  [
    /metadata|exif|redact|steg|takeout|dimension|histogram|scanner|viewer|editor|extractor|blind|palette/,
    "View, edit and privacy",
  ],
  [
    /colou?r|hue|sepia|gray|invert|gamma|duotone|enhance|black-and|solarize|posterize|background|green-screen|lut/,
    "Colours",
  ],
  [/./, "Effects and filters"],
];
const PDFS: [RegExp, string][] = [
  [/password|protect|unlock|restrict|sign|redact|metadata|flatten|annotations/, "Protect, sign and clean"],
  [/pdf-to|to-pdf|extractor|table|screenshot|contact-sheet/, "Convert"],
  [/inspector|counter|checker|analyzer|search|compare|highlights|size-and|viewer|presentation/, "View and inspect"],
  [/page|rotat|split|merge|booklet|crop|front-and-back/, "Pages"],
  [/./, "Edit and mark"],
];
const TEXT: [RegExp, string][] = [
  [/count|analy|check|find(?!-and)|detect|readab|density|summar|extract|reading|passive/, "Count, check and find"],
  [/./, "Clean and change"],
];

/** The submenu a tool sits in. */
export function groupOf(d: Def): string {
  if (extsFor(d) === "any") return "Any file";
  const pick = (rules: [RegExp, string][]) => rules.find(([re]) => re.test(d.id))![1];
  if (d.category === "Social") return "Social media sizes";
  if (d.io.in === "video") return "Video";
  if (d.io.in === "audio") return "Audio";
  const exts = extsFor(d) as string[];
  if (exts.includes("pdf")) return pick(PDFS);
  if (exts.includes("jpg") || d.category === "Images") return pick(PICTURES);
  if (d.category === "Text & writing") return pick(TEXT);
  return d.category === "Media" ? "Audio" : d.category.replace("&", "and");
}

export interface MenuTool {
  id: string;
  title: string;
  flow: Flow;
  many: boolean;
}
export interface Menu {
  tools: Map<string, MenuTool>;
  /** One entry per set of types that share a menu. */
  types: { exts: string[]; top: string[]; groups: [string, string[]][] }[];
}

/** The whole menu, from every built Windows tool. */
export function buildMenu(defs: Def[]): Menu {
  const offered = defs
    .filter((d) => d.platforms.includes("windows") && extsFor(d))
    .sort((a, b) => a.name.localeCompare(b.name, "en"));
  const tools = new Map<string, MenuTool>();
  for (const d of offered) {
    const flow = flowOf(d);
    const name = d.name.replaceAll("&", "and").replace(/\s*\((?!.*KB).*\)\s*$/, "");
    // Windows' own habit: dots mean something is asked before anything happens.
    const title = flow === "run" && leastFiles(d.id) < 2 ? name : `${name}…`;
    tools.set(d.id, { id: d.id, title, flow, many: takesMany(d, flow) });
  }
  const all = [...new Set(offered.flatMap((d) => (extsFor(d) === "any" ? [] : extsFor(d)!)))].sort();
  const types = new Map<string, Menu["types"][number]>();
  for (const e of all) {
    const fit = offered.filter((d) => extsFor(d) === "any" || extsFor(d)!.includes(e));
    const has = new Set(fit.map((d) => d.id));
    const main = fit.filter((d) => extsFor(d) !== "any" && !beside(d.id, e)).map((d) => d.id);
    const common = COMMON.filter((id) => has.has(id) && !beside(id, e));
    // A type with only a few tools of its own shows them all at the top.
    const top = [
      ...new Set(main.length <= 5 ? [...common.filter((id) => main.includes(id)), ...main, ...common] : common),
    ].slice(0, TOP);
    const groups = new Map<string, string[]>();
    for (const d of fit)
      groups.set(groupOf(d), [...(groups.get(groupOf(d)) ?? []), beside(d.id, e) ? `+${d.id}` : d.id]);
    const last = groups.get("Any file");
    groups.delete("Any file");
    // A submenu that only repeats the top isn't worth opening.
    const list = [...groups]
      .filter(([, x]) => !x.every((id) => top.includes(id)))
      .sort((a, b) => b[1].length - a[1].length);
    if (last) list.push(["Any file", last]);
    const key = JSON.stringify([top, list]);
    const same = types.get(key);
    if (same) same.exts.push(e);
    else types.set(key, { exts: [e], top, groups: list });
  }
  return { tools, types: [...types.values()] };
}

/** One line per tool, then one per set of types; tabs between the parts. A + marks a tool that needs a file of its
    main type in the selection as well. */
export function menuFile(m: Menu): string {
  const lines = [...m.tools.values()].map((t) =>
    ["t", t.id, t.title, t.flow === "app" ? "app" : "quick", t.many ? "many" : "one"].join("\t"),
  );
  for (const t of m.types)
    lines.push(
      ["e", t.exts.join(" "), t.top.join(" "), ...t.groups.map(([g, ids]) => `${g}=${ids.join(" ")}`)].join("\t"),
    );
  return lines.join("\n") + "\n";
}

/** The tools offered for these files, group by group, read from the menu file: "Find a tool" in the small window. */
export function toolsFor(file: string, exts: string[], count: number): [string, { id: string; title: string }[]][] {
  const rows = file.split(/\r?\n/).map((l) => l.split("\t"));
  const tools = new Map(rows.filter((r) => r[0] === "t").map((r) => [r[1]!, { title: r[2]!, many: r[4] === "many" }]));
  const kinds = exts.map((e) => {
    const r = rows.find((r) => r[0] === "e" && r[1]!.split(" ").includes(e));
    const groups = (r?.slice(3) ?? []).map((g) => [g.slice(0, g.indexOf("=")), g.slice(g.indexOf("=") + 1).split(" ")]);
    return [["Top tools", r?.[2]!.split(" ") ?? []], ...groups] as [string, string[]][];
  });
  const has = kinds.map((k) => new Set(k.flatMap(([, ids]) => ids)));
  const seen = new Set<string>();
  const out = new Map<string, { id: string; title: string }[]>();
  for (const k of kinds)
    for (const [group, ids] of k)
      for (const id of ids.map((x) => x.replace("+", ""))) {
        const t = tools.get(id);
        const fits = has.every((s) => s.has(id) || s.has(`+${id}`)) && has.some((s) => s.has(id));
        if (!t || seen.has(id) || !fits || (count > 1 && !t.many)) continue;
        seen.add(id);
        out.set(group, [...(out.get(group) ?? []), { id, title: t.title }]);
      }
  return [...out];
}

/** The tools that take every file, for a type with none of its own. */
export function anyFileTools(file: string, count: number): [string, { id: string; title: string }[]][] {
  const rows = file.split(/\r?\n/).map((l) => l.split("\t"));
  const any = rows.find((r) => r[0] === "e")?.find((g) => g.startsWith("Any file="));
  const ids = new Set(any?.slice(9).split(" "));
  const list = rows.filter((r) => r[0] === "t" && ids.has(r[1]!) && (count < 2 || r[4] === "many"));
  return list.length ? [["Any file", list.map((r) => ({ id: r[1]!, title: r[2]! }))]] : [];
}
