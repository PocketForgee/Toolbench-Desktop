// What a tool that works on files shows on Windows before it has one (DESIGN.md §8): a drawing of what goes in and what
// comes out, the button, the steps or what the tool can do, and files opened before that it takes. Only imported behind
// PC, so the phone's bundle leaves it out.
import { useEffect, useState, type ReactNode, type Ref } from "react";
import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { byId, hue } from "../core/catalog";
import { typed, type PickedFile } from "../core/files";
import type { DocMeta } from "../core/db";
import { fmtBytes, plural, relTime } from "../core/format";
import { inTauri } from "../core/ipc";
import { probeImage } from "../core/jobs";
import type { IO } from "../core/types";
import { Icon } from "../design/Icon";
import type { IconName } from "../design/icons";
import { lookOf } from "../design/toolIcon";
import { openHere } from "../shell/opener";
import { kindOf } from "../shell/openWith";
import { lightCtx, type AnyDef } from "../templates/common";
import { Button, DropArt, dropClick, dropKind, IconBadge, IconButton, type DropKind } from "./kit";
import { rich } from "./rich";

const IMG = "jpg jpeg png webp gif bmp avif tif tiff ico svg heic";
/** Studios open files by themselves and don't list the types in their definition. What they can do is from there. */
const STUDIOS: Record<string, { exts?: string; can: [IconName, string][] }> = {
  "photo-editor": {
    exts: "jpg jpeg png webp bmp heic avif tif tiff",
    can: [
      ["rotate", "Turn and mirror"],
      ["crop", "Crop to a shape"],
      ["sun", "Brightness and contrast"],
      ["blend", "Colour, black & white, sepia"],
      ["history", "Undo and redo any step"],
      ["save", "Save a new copy at full size"],
    ],
  },
  "image-viewer": {
    exts: IMG,
    can: [
      ["zoom", "Zoom in and pan"],
      ["rotate", "Turn"],
      ["pages", "Step through a batch"],
      ["play", "Play a slideshow"],
      ["inspect", "See size and pixels"],
    ],
  },
  "screenshot-annotator-arrows-numbered-steps": {
    exts: IMG,
    can: [
      ["send", "Arrows and boxes"],
      ["counter", "Steps that number themselves"],
      ["type", "Text and a highlighter"],
      ["eyeoff", "Pixelate names and passwords"],
      ["save", "Save a full-size PNG"],
    ],
  },
  "epub-reader": {
    exts: "epub",
    can: [
      ["book", "Chapters in order, with pictures"],
      ["type", "Text size, serif or sans"],
      ["moon", "Day, sepia or night paper"],
      ["pin", "Remembers where you stopped"],
    ],
  },
  "pdf-form-builder": {
    can: [
      ["type", "Boxes for text and long text"],
      ["checklist", "Tick boxes and lists"],
      ["pen", "Name every field"],
      ["save", "Any PDF app can fill it in"],
    ],
  },
  "pdf-form-filler": {
    can: [
      ["checklist", "Every field in a plain list"],
      ["search", "Click a box to find its field"],
      ["save", "Save it editable or flattened"],
    ],
  },
  "pdf-annotator": {
    can: [
      ["pen", "Highlight, underline, strike"],
      ["note", "Sticky notes and text"],
      ["brush", "Pen marks, boxes, arrows"],
      ["chat", "Real comments other apps can read"],
    ],
  },
  "pdf-editor": {
    can: [
      ["type", "Add text"],
      ["eraser", "White out what should go"],
      ["pen", "Boxes, lines, arrows, pen"],
      ["image", "Place pictures"],
      ["hand", "Move or delete any mark"],
    ],
  },
  "pdf-studio": {
    can: [
      ["merge", "Mix pages from several PDFs"],
      ["sort", "Drag them into order"],
      ["rotate", "Turn, copy, delete"],
      ["plus", "Add blank pages"],
      ["save", "Save all, or the ones you select"],
    ],
  },
  "page-organizer": {
    can: [
      ["grid", "Every page as a thumbnail"],
      ["sort", "Drag them into order"],
      ["rotate", "Turn, copy, delete"],
      ["plus", "Add blank pages"],
      ["save", "Save one tidy PDF"],
    ],
  },
  "pdf-presentation-mode": {
    can: [
      ["monitor", "Full screen, page by page"],
      ["send", "Arrow keys, Space or a clicker"],
      ["moon", "B blanks the screen"],
      ["clock", "A clock shows time spent"],
    ],
  },
  "pdf-viewer": {
    can: [
      ["search", "Find words, every match marked"],
      ["zoom", "Zoom"],
      ["moon", "Night mode"],
      ["pin", "Jump to a page or bookmark"],
    ],
  },
  "csv-studio": {
    exts: "csv tsv txt",
    can: [
      ["data", "Any size, even 500 MB"],
      ["sort", "Click a column to sort"],
      ["sliders", "Filter, and search all columns"],
      ["inspect", "Open a row to read it whole"],
      ["save", "Save the result"],
    ],
  },
  "excel-viewer": {
    exts: "xlsx xls xlsm xlsb ods",
    can: [
      ["layers", "Switch between sheets"],
      ["sort", "Sort and filter"],
      ["search", "Search every row"],
      ["save", "Save a sheet as CSV"],
    ],
  },
  "parquet-viewer": {
    exts: "parquet",
    can: [
      ["data", "Columns with their types"],
      ["sort", "Sort and filter"],
      ["search", "Search every row"],
      ["save", "Save the table as CSV"],
    ],
  },
};

/** Studios that don't start with a file: what they start with, and what they do. */
type SceneKind = "folder" | "camera" | "screen" | "phone";
const PLAIN: Record<string, { scene: SceneKind; can?: [IconName, string][] }> = {
  "disk-space-analyzer": {
    scene: "folder",
    can: [
      ["chart", "The heaviest folders first"],
      ["folder", "Go down level by level"],
      ["send", "Open any of them in Explorer"],
      ["lock", "Only looks, changes nothing"],
    ],
  },
  "large-file-finder": {
    scene: "folder",
    can: [
      ["sort", "The 500 largest files, biggest first"],
      ["sliders", "Leave out the small ones"],
      ["send", "Open any of them in Explorer"],
    ],
  },
  "empty-folder-finder": {
    scene: "folder",
    can: [
      ["search", "Folders with no files anywhere inside"],
      ["checklist", "See the list first"],
      ["trash", "Remove them in one go"],
      ["shield", "One that gained a file is kept"],
    ],
  },
  "bulk-file-organizer": {
    scene: "folder",
    can: [
      ["folder", "Sort by kind, type or month"],
      ["inspect", "See every move before it happens"],
      ["shield", "Never writes over a file"],
      ["history", "Undo the last run"],
    ],
  },
  "photo-organizer-by-date": {
    scene: "folder",
    can: [
      ["calendar", "Folders by year, month or day"],
      ["image", "Uses the date the camera saved"],
      ["inspect", "See every move before it happens"],
      ["history", "Undo the last run"],
    ],
  },
  "webcam-photo": {
    scene: "camera",
    can: [
      ["clock", "A 3 or 10 second timer"],
      ["image", "Saved as a JPG"],
      ["shield", "The photo stays on this PC"],
    ],
  },
  "webcam-recorder": { scene: "camera" },
  "qr-code-scanner": {
    scene: "camera",
    can: [
      ["wifi", "Wi-Fi codes show the network"],
      ["user", "Contact cards show each field"],
      ["link", "Links are shown, never opened"],
      ["image", "Works on a photo or screenshot"],
    ],
  },
  "document-scanner-camera-pdf": {
    scene: "camera",
    can: [
      ["crop", "Straighten by dragging the corners"],
      ["blend", "Black and white, grey or colour"],
      ["pages", "Several pages in one PDF"],
      ["image", "Photos you already have work too"],
    ],
  },
  "screen-recorder": { scene: "screen" },
  "wi-fi-file-transfer-pc-phone-qr": {
    scene: "phone",
    can: [
      ["wifi", "Put both devices on the same Wi-Fi"],
      ["qr", "Scan the code with the phone's camera"],
      ["send", "Send files either way"],
      ["shield", "Straight between the two, over plain HTTP: use a Wi-Fi you trust"],
      ["clock", "Stops after 30 minutes with nothing sent"],
    ],
  },
  "subtitle-editor-srt-vtt": {
    scene: "screen",
    can: [
      ["play", "Watch the video with its cues"],
      ["clock", "Set start and end while it plays"],
      ["type", "Edit the text"],
      ["save", "Save as SRT or VTT"],
    ],
  },
};

const BY_IO: Partial<Record<IO, string>> = {
  "image[]": "jpg jpeg png webp gif bmp heic avif tif tiff",
  pdf: "pdf",
  "pdf[]": "pdf",
  csv: "csv tsv",
  video: "mp4 mov webm mkv avi m4v",
  audio: "mp3 wav m4a flac ogg aac opus",
  json: "json",
};
function extsOfTool(def: AnyDef): string[] {
  const own = def.file?.exts ?? def.inspect?.exts;
  if (own?.length) return own;
  const s = STUDIOS[def.id]?.exts ?? BY_IO[def.io.in] ?? (byId.get(def.id)?.category === "PDF" ? "pdf" : "");
  return s ? s.split(" ") : [];
}

// ---------- the drawing ----------
/** "JPG" for heic-to-jpg, "PDF" for images-to-pdf: the type a tool makes, when its name says so. */
const MADE: Record<string, string> = {
  word: "DOCX",
  excel: "XLSX",
  powerpoint: "PPTX",
  markdown: "MD",
  text: "TXT",
  images: "JPG",
};
const madeOf = (id: string) => {
  const m =
    /-to-(jpg|png|webp|avif|pdf|word|excel|powerpoint|markdown|html|text|images|gif|mp3|mp4|csv|json|wav|epub)\b/.exec(
      id,
    );
  return m ? (MADE[m[1]!] ?? m[1]!.toUpperCase()) : null;
};
function outKind(def: AnyDef, art: DropKind): DropKind {
  const made = madeOf(def.id);
  if (made === "PDF") return "pdf";
  if (made === "CSV" || made === "XLSX") return "sheet";
  if (made && /DOCX|PPTX|MD|HTML|TXT|JSON|EPUB/.test(made)) return "text";
  const k = def.io.out === "none" || def.io.out === "file[]" ? art : dropKind(def.io.out, []);
  return def.io.out === "text" ? "text" : k === "file" ? art : k;
}

const Arrow = () => (
  <svg className="fl-arrow" viewBox="0 0 64 28" aria-hidden="true">
    <path d="M3 17C14 7 26 22 37 13c6-5 13-3 22 0" />
    <path d="M50 5c3 3 6 5.5 10 8-4 1.500-8 4-11 8" />
  </svg>
);

const SCENE: Record<SceneKind, ReactNode> = {
  folder: (
    <>
      <path d="M8 26q0-8 8-8h24l9 10h47q8 0 8 8v46q0 8-8 8H16q-8 0-8-8z" fill="var(--p-amber)" />
      <path d="M26 34h52v40H26z" fill="var(--card)" />
      <path d="M34 44h36M34 52h24" />
      <path d="M8 50q0-6 6-6h84q6 0 6 6v32q0 8-8 8H16q-8 0-8-8z" fill="var(--p-amber)" />
    </>
  ),
  camera: (
    <>
      <path d="M22 88q34-10 68 0" />
      <path d="M56 72v13" />
      <circle cx="56" cy="42" r="32" fill="var(--p-blue)" />
      <circle cx="56" cy="42" r="17" fill="var(--card)" />
      <circle cx="56" cy="42" r="8" fill="var(--outline)" />
      <path d="M61 33q4 2 5 6" />
    </>
  ),
  screen: (
    <>
      <rect x="6" y="10" width="100" height="64" rx="7" fill="var(--card)" />
      <path d="M6 24h100V17q0-7-7-7H13q-7 0-7 7z" fill="var(--p-rose)" />
      <path d="M46 74l-4 14h28l-4-14" fill="var(--card)" />
      <path d="M46 36l22 13-22 13z" fill="var(--p-rose)" />
    </>
  ),
  phone: (
    <>
      <rect x="6" y="20" width="62" height="44" rx="6" fill="var(--card)" />
      <path d="M2 72h70l-4 8H6z" fill="var(--p-slate, var(--raised))" />
      <rect x="78" y="28" width="30" height="54" rx="6" fill="var(--p-sage)" />
      <path d="M89 75h8" />
      <path d="M24 44q13-13 26 0M31 51q6-6 12 0" />
      <circle cx="37" cy="57" r="1.5" />
    </>
  ),
};

/** What goes in, the tool, and what comes out. */
export function Flow({ def, art }: { def: AnyDef; art: DropKind }) {
  const meta = byId.get(def.id);
  const made = madeOf(def.id);
  const scene = PLAIN[def.id]?.scene;
  const out = scene || def.io.out === "none" ? null : outKind(def, art);
  return (
    <div className="flow" aria-hidden="true">
      {scene ? (
        <svg className="fl-scene" viewBox="0 0 112 96">
          {SCENE[scene]}
        </svg>
      ) : (
        <DropArt kind={art} />
      )}
      <Arrow />
      <span className="fl-tool" style={{ ["--h" as string]: hue(meta?.category ?? "Files") }}>
        <Icon name={meta ? lookOf(meta).icon : "file"} size={52} />
      </span>
      {out && (
        <>
          <Arrow />
          <span className="fl-out">
            <DropArt kind={out} label={made ?? undefined} />
            {made && (out === "image" || out === "video" || out === "audio") && <span className="fl-made">{made}</span>}
          </span>
        </>
      )}
    </div>
  );
}

/** Finished files that have no picture of their own: each as a paper with its type, name and size. */
export function MadeFiles({ outs }: { outs: { name: string; size: number }[] }) {
  const shown = outs.slice(0, 24);
  return (
    <ul className="made" data-one={outs.length === 1 || undefined}>
      {shown.map((o, i) => {
        const e = (o.name.split(".").pop() ?? "").toLowerCase();
        return (
          <li key={i}>
            <DropArt kind={dropKind("file[]", [e])} label={e.slice(0, 5).toUpperCase()} />
            <span className="t">{o.name}</span>
            <span className="s num">{fmtBytes(o.size)}</span>
          </li>
        );
      })}
      {outs.length > shown.length && <li className="s">and {outs.length - shown.length} more</li>}
    </ul>
  );
}

// ---------- files opened before ----------
const PICTURE = /\.(jpe?g|png|webp|gif|bmp)$/i;

/** A file as a card: its picture, or its type's icon. */
export function FileCard({ f, onClick }: { f: PickedFile; onClick(): void }) {
  const [src, setSrc] = useState<string | null>(null);
  const picture = PICTURE.test(f.name);
  useEffect(() => {
    if (!picture || !inTauri()) return;
    let live = true;
    probeImage(f).then(
      (p) => live && setSrc(convertFileSrc(p.thumb)),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [f, picture]);
  const k = kindOf(f.name);
  const folder = f.uri.split(/[\\/]/).at(-2);
  return (
    <button type="button" className="fcard" title={f.uri} onClick={onClick}>
      {src ? (
        <img src={src} alt="" />
      ) : (
        <span className="fcard-i" style={{ ["--h" as string]: k ? `var(--p-${k.d})` : "var(--raised)" }}>
          <Icon name={k?.ic ?? "file"} size={24} />
        </span>
      )}
      <span className="tx">
        <span className="t">{f.name}</span>
        <span className="s num">
          {fmtBytes(f.size)}
          {folder ? ` · ${folder}` : ""}
        </span>
      </span>
    </button>
  );
}

/** The one file a page is about: its picture, or a paper with its type. */
export function FileFace({ f }: { f: PickedFile }) {
  const [got, setGot] = useState<{ uri: string; src: string } | null>(null);
  const picture = PICTURE.test(f.name);
  useEffect(() => {
    if (!picture || !inTauri()) return;
    let live = true;
    probeImage(f, 960).then(
      (p) => live && setGot({ uri: f.uri, src: convertFileSrc(p.thumb) }),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [f, picture]);
  const ext = (f.name.split(".").pop() ?? "").toLowerCase();
  return (
    <div className="face">
      {got?.uri === f.uri ? (
        <img src={got.src} alt="" />
      ) : (
        <DropArt kind={dropKind("file[]", [ext])} label={ext.slice(0, 5).toUpperCase()} />
      )}
    </div>
  );
}

/** Files opened lately with these types, that are still where they were. */
export function useRecentFiles(exts: string[], max: number): PickedFile[] {
  const [files, setFiles] = useState<PickedFile[]>([]);
  const key = exts.join(" ");
  useEffect(() => {
    if (!inTauri()) return;
    let live = true;
    invoke<{ files: Omit<PickedFile, "mime">[] } | null>("plugin:toolkit|recent_files", {
      exts: key ? key.split(" ") : [],
      max,
    }).then(
      (r) => live && setFiles(typed(r?.files ?? [])),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [key, max]);
  return files;
}

// ---------- the start screen ----------
/** Room for the drawing, the button and what follows; `side` holds the tool's options. */
export function Start({
  def,
  title,
  note,
  button,
  onPick,
  side,
  plain,
  disabled,
  more,
}: {
  def: AnyDef;
  title: string;
  note?: string;
  button: string;
  onPick(): void;
  side?: ReactNode;
  /** It starts with a folder, a camera or a switch, not a file (`Ready` in templates/common.tsx). */
  plain?: boolean;
  disabled?: boolean;
  more?: [string, () => void];
}) {
  const exts = extsOfTool(def);
  const recent = useRecentFiles(exts, plain ? 0 : 6);
  const art = dropKind(def.io.in, exts);
  const can = (STUDIOS[def.id] ?? PLAIN[def.id])?.can;
  const shown = exts.filter((e) => !/^(jpeg|tif|m4v|heif|markdown|htm)$/.test(e));
  return (
    <div className="start" data-side={side || can ? "" : undefined} data-plain={plain || undefined}>
      <div className="drop start-drop" onClick={plain ? undefined : dropClick}>
        <Flow def={def} art={art} />
        <h2>{title}</h2>
        <p>{rich(def.about)}</p>
        <div className="btns">
          <Button variant="primary" icon={plain ? undefined : "plus"} disabled={disabled} onClick={onPick}>
            {button}
          </Button>
          {more && (
            <Button disabled={disabled} onClick={more[1]}>
              {more[0]}
            </Button>
          )}
          {!plain && (
            <span className="or">
              or drop {def.file ? "them" : "it"} here <kbd>Ctrl</kbd>
              <kbd>O</kbd>
            </span>
          )}
        </div>
        {!plain && shown.length > 0 && (
          <ul className="kinds" aria-label="Files it takes">
            {shown.slice(0, 9).map((e) => (
              <li key={e}>{e.toUpperCase()}</li>
            ))}
            {shown.length > 9 && <li>and {shown.length - 9} more</li>}
          </ul>
        )}
        {note && <span className="hand">{note}</span>}
      </div>
      {side ? (
        <div className="start-side">{side}</div>
      ) : (
        can && (
          <section className="start-side can" aria-labelledby="can-h">
            <h2 id="can-h">What you can do</h2>
            <ul>
              {can.map(([icon, text]) => (
                <li key={text}>
                  <IconBadge icon={icon} tint={hue(byId.get(def.id)?.category ?? "Files")} />
                  {text}
                </li>
              ))}
            </ul>
          </section>
        )
      )}
      {plain ? null : recent.length > 0 ? (
        <section className="start-foot" aria-labelledby="again-h">
          <h2 id="again-h">Open again</h2>
          <div className="fcards">
            {recent.map((f) => (
              <FileCard key={f.uri} f={f} onClick={() => openHere([f])} />
            ))}
          </div>
        </section>
      ) : (
        !can && <Steps def={def} />
      )}
    </div>
  );
}

/** A text tool's own example, run for real; or, where one can't run, what will be here. */
export function Example({
  def,
  mine,
  use,
}: {
  def: AnyDef;
  /** There is text already, so the pane is empty for another reason. */
  mine: boolean;
  use(input: string, opts?: object): void;
}) {
  const [got, setGot] = useState<{ id: string; out: string } | null>(null);
  // Online and secret tools run only on the user's own words.
  const eg =
    def.action || def.secret
      ? undefined
      : def.examples.find((e) => typeof e.input === "string" && e.input.trim() && !e.error && !e.fetch);
  useEffect(() => {
    if (!eg || mine) return;
    let live = true;
    Promise.resolve(def.run(eg.input, { ...(def.options?.defaults ?? {}), ...eg.opts }, lightCtx())).then(
      (o: unknown) => {
        const text = Array.isArray(o)
          ? (o as { label: string; value: string }[]).map((s) => `${s.label}: ${s.value}`).join("\n")
          : typeof o === "string"
            ? o
            : "";
        if (live) setGot({ id: def.id, out: text });
      },
      () => {},
    );
    return () => {
      live = false;
    };
  }, [def, eg, mine]);
  const meta = byId.get(def.id);
  if (mine || !eg || got?.id !== def.id || !got.out)
    return (
      <div className="eg none">
        <span className="fl-tool" style={{ ["--h" as string]: hue(meta?.category ?? "Files") }} aria-hidden="true">
          <Icon name={meta ? lookOf(meta).icon : "text"} size={36} />
        </span>
        {def.action ? `Type something, then ${def.action}` : "The result shows here as you type"}
      </div>
    );
  const cut = (s: string) => (s.length > 420 ? `${s.slice(0, 420)}…` : s);
  return (
    <div className="eg">
      <span className="eg-l">For example</span>
      <pre>{cut(String(eg.input))}</pre>
      <Arrow />
      {def.image ? (
        <img className="eg-img" alt="" src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(got.out)}`} />
      ) : (
        <pre className="eg-out">{cut(got.out)}</pre>
      )}
      <Button icon="wand" onClick={() => use(String(eg.input), eg.opts)}>
        Try this example
      </Button>
    </div>
  );
}

/** The word on the button that runs a file tool. Some definitions only have the phone's "Done". */
export const goWord = (def: AnyDef) =>
  def.file!.verb[1] !== "Done" ? def.file!.verb[1] : / to /i.test(def.name) ? "Convert" : "Start";

function Steps({ def }: { def: AnyDef }) {
  const spec = def.file;
  const labels = (def.options?.fields ?? [])
    .filter((f) => !f.when || f.when(def.options!.defaults))
    .map((f) => f.label)
    .slice(0, 3);
  const steps: [IconName, string, string][] = [
    ["plus", spec ? `Add ${spec.noun[1]}` : "Open a file", spec?.hint ?? def.inspect?.hint ?? ""],
    ...(labels.length ? [["sliders", "Set it up", labels.join(", ")] as [IconName, string, string]] : []),
    spec
      ? ["check", goWord(def), "Look at the result, then save it. The files you added stay as they are"]
      : ["inspect", "Read the result", "It appears here. Copy it or save it"],
  ];
  return (
    <ol className="start-foot steps">
      {steps.map(([icon, t, s], i) => (
        <li key={t}>
          <span className="step-n num" aria-hidden="true">
            {i + 1}
          </span>
          <span className="tx">
            <span className="t">
              <Icon name={icon} size={18} /> {t}
            </span>
            <span className="s">{rich(s)}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

// ---------- what a sound tool makes, drawn from its own numbers ----------
const TAU = Math.PI * 2;
const line = (n: number, y: (i: number) => number) => {
  let d = "";
  for (let i = 0; i <= n; i++) d += `${i ? "L" : "M"}${((i / n) * 800).toFixed(1)} ${(100 - y(i) * 84).toFixed(1)}`;
  return d;
};
/** Noise from a fixed seed, so the picture holds still. */
function noise(kind: string) {
  let seed = 7;
  let slow = 0;
  const ys = Array.from({ length: 401 }, () => {
    seed = (seed * 16807) % 2147483647;
    const white = (seed / 2147483647) * 2 - 1;
    slow = slow * (kind === "brown" ? 0.985 : 0.8) + white * 0.2;
    return kind === "white" ? white : kind === "brown" ? slow : white * 0.35 + slow;
  });
  const top = Math.max(...ys.map(Math.abs));
  return line(400, (i) => ys[i]! / top);
}

/** The shape of a tone, a beat or a noise. */
export function SoundWave({ shape, hz }: { shape: string; hz: number }) {
  // More waves fit as the tone rises; the line below says how short the piece is.
  const turns = 1.5 + 4 * Math.log10(Math.max(1, hz / 20));
  const at = (x: number) => {
    const p = (x * turns) % 1;
    return shape === "square"
      ? p < 0.5
        ? 0.8
        : -0.8
      : shape === "sawtooth"
        ? 2 * p - 1
        : shape === "triangle"
          ? 1 - 4 * Math.abs(p - 0.5)
          : Math.sin(TAU * p);
  };
  const d =
    hz === 0
      ? noise(shape)
      : shape === "beat"
        ? line(1600, (i) => Math.sin((i / 1600) * TAU * 90) * Math.abs(Math.cos((i / 1600) * Math.PI * hz)))
        : line(800, (i) => at(i / 800));
  return (
    <figure className="wave">
      <svg viewBox="0 0 800 200" preserveAspectRatio="none" aria-hidden="true">
        <path className="mid" d="M0 100h800" />
        <path d={d} />
      </svg>
      {hz > 0 && (
        <figcaption className="num">
          {shape === "beat" ? "How the loudness swells in one second" : `${((turns / hz) * 1000).toFixed(2)} ms of it`}
        </figcaption>
      )}
    </figure>
  );
}

/** Pitch over time, for a sweep. */
export function Graph({ f0, f1, secs, log }: { f0: number; f1: number; secs: number; log: boolean }) {
  const y = (f: number) => (Math.log10(f) / Math.log10(22000)) * 180;
  const at = (x: number) => (log ? f0 * (f1 / f0) ** x : f0 + (f1 - f0) * x);
  let d = "";
  for (let i = 0; i <= 100; i++) d += `${i ? "L" : "M"}${i * 8} ${(190 - y(at(i / 100))).toFixed(1)}`;
  const hz = (f: number) => `${f.toLocaleString("en-US")} Hz`;
  return (
    <figure className="wave tall">
      <svg viewBox="0 0 800 200" preserveAspectRatio="none" aria-hidden="true">
        {[10, 100, 1000, 10000].map((f) => (
          <path key={f} className="mid" d={`M0 ${190 - y(f)}h800`} />
        ))}
        <path d={d} />
      </svg>
      <figcaption className="num ends">
        <span>{hz(f0)} at the start</span>
        <span>
          {hz(f1)} after {secs} s
        </span>
      </figcaption>
    </figure>
  );
}

// ---------- saved documents ----------
/** A studio's documents as cards, or the way to the first one. */
export function Docs({
  def,
  noun,
  list,
  rows,
  open,
  start,
  bring,
  duplicate,
  save,
  remove,
}: {
  def: AnyDef;
  noun: string;
  list: DocMeta[];
  rows: Ref<HTMLUListElement>;
  open(id: string): void;
  start(): void;
  bring(): void;
  duplicate(m: DocMeta): void;
  save(m: DocMeta): void;
  remove(m: DocMeta): void;
}) {
  const meta = byId.get(def.id);
  const tint = hue(meta?.category ?? "Files");
  const icon = meta ? lookOf(meta).icon : "note";
  if (!list.length)
    return (
      <div className="docs docs-none">
        <div className="drop start-drop">
          <div className="flow" aria-hidden="true">
            <span className="doc-face" style={{ ["--h" as string]: tint }} />
            <span className="fl-tool" style={{ ["--h" as string]: tint }}>
              <Icon name={icon} size={52} />
            </span>
            <span className="doc-face" style={{ ["--h" as string]: tint }} />
          </div>
          <h2>No {plural(noun)} yet</h2>
          <p>Start one, or import a copy you exported. It saves itself as you go, on this PC only.</p>
          <div className="btns">
            <Button variant="primary" icon="plus" onClick={start}>
              New {noun}
            </Button>
            <Button icon="upload" onClick={bring}>
              Import
            </Button>
          </div>
        </div>
      </div>
    );
  return (
    <ul ref={rows} className="docs">
      <li className="doc-new">
        <button type="button" onClick={start}>
          <Icon name="plus" size={24} />
          New {noun}
        </button>
        <button type="button" className="lnk" onClick={bring}>
          Import
        </button>
      </li>
      {list.map((m) => (
        <li key={m.id}>
          <button type="button" className="doc" onClick={() => open(m.id)}>
            <span className="doc-top" style={{ ["--h" as string]: tint }}>
              <Icon name={icon} size={36} />
            </span>
            <span className="t">{m.title}</span>
            <span className="s">Edited {relTime(m.updated)}</span>
          </button>
          <span className="doc-acts">
            <IconButton icon="pages" size={20} label={`Duplicate ${m.title}`} onClick={() => duplicate(m)} />
            <IconButton icon="save" size={20} label={`Export ${m.title}`} onClick={() => save(m)} />
            <IconButton icon="trash" size={20} label={`Delete ${m.title}`} onClick={() => remove(m)} />
          </span>
        </li>
      ))}
    </ul>
  );
}
