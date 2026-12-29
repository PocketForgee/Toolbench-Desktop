// Pieces every template shares: options form, run context, copy/save, Send to.
import { useEffect, useId, useState, type ReactNode } from "react";
import { useNavigate } from "@tanstack/react-router";
import { invoke } from "@tauri-apps/api/core";
import { byId, PLATFORM } from "../core/catalog";
import { createDocument, downloadsUri, openFd, showSaved, savedIn } from "../core/files";
import { bytesBody, inTauri, toBytes } from "../core/ipc";
import { consumersOf, savePipeline, sendTo } from "../core/pipeline";
import type { IO, OptionField, PreviewBox, RunContext, ToolDef } from "../core/types";
import { ToolError } from "../core/types";
import { rich } from "../ui/rich";
import { svgSrc } from "../tools/_lib/svg";
import { Icon } from "../design/Icon";
import { lookOf } from "../design/toolIcon";
import { parseNum } from "../core/format";
import { toast } from "../ui/feedback";
import { openHere } from "../shell/opener";
import { Button, Card, Chips, DropArea, dropKind, Section, Segmented, Slider, Select } from "../ui/kit";
import { PC } from "../ui/motion";
import { Start } from "../ui/pcStart";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyDef = ToolDef<any, any, any>;

export const lightCtx = (signal = new AbortController().signal): RunContext => ({
  signal,
  progress: () => {},
  engine: (command, args) => invoke(command, args),
});

/** Tools whose point is a smaller file: their result leads with how much smaller. */
export const shrinks = (id: string) => /compress|optimi|target-size/.test(id);

/** The message to show for a failed run: a ToolError as written, anything else as a plain fallback. */
export const errorText = (e: unknown) =>
  e instanceof ToolError ? e.message : e instanceof Error ? `Something went wrong: ${e.message}` : String(e);

/** The tool's one-paragraph intro. Viewers and editors pass `hide` once a file is open, so the page gets the room. */
export function About({ def, hide }: { def: AnyDef; hide?: boolean }) {
  if (hide) return null;
  const about = <p className="about">{rich(def.about)}</p>;
  // A studio that hides this once a file is open starts empty: on Windows that space takes the file.
  if (PLATFORM !== "windows" || hide === undefined || def.template !== "studio") return about;
  if (PC) return <Start def={def} title="Open a file to begin" button="Choose a file" onPick={() => void openHere()} />;
  return (
    <>
      {about}
      <div className="starter">
        <DropArea
          compact
          art={dropKind(def.io.in, [])}
          title="Drop a file here"
          text="or pick one from this PC"
          note="nothing is uploaded"
        >
          <Button variant="primary" icon="plus" onClick={() => openHere()}>
            Choose a file
          </Button>
        </DropArea>
      </div>
    </>
  );
}

/** The way into a studio that starts with a folder, a camera or a switch. On Windows, before it starts, that is a
 *  start screen; everywhere else the text about the tool and what is given as children. */
export function Ready({
  def,
  when,
  children,
  ...start
}: {
  def: AnyDef;
  when: boolean;
  title: string;
  button: string;
  disabled?: boolean;
  onPick(): void;
  more?: [string, () => void];
  children?: ReactNode;
}) {
  if (PC && when) return <Start def={def} plain {...start} />;
  return (
    <>
      <About def={def} />
      {children}
    </>
  );
}

/** Renders a ToolDef's option fields. */
export function Options<O extends Record<string, unknown>>({
  fields,
  value,
  onChange,
  locked,
}: {
  fields: OptionField[];
  value: O;
  onChange(v: O): void;
  locked?: boolean;
}) {
  const set = (k: string, v: unknown) => onChange({ ...value, [k]: v });
  return (
    <Card className={locked ? "disabled-sec" : undefined}>
      {fields
        .filter((f) => !f.when || f.when(value))
        .map((f) => (
          <Field key={f.key} f={f} v={value[f.key]} set={(v) => set(f.key, v)} locked={locked} />
        ))}
    </Card>
  );
}

function Field({ f, v, set, locked }: { f: OptionField; v: unknown; set(v: unknown): void; locked?: boolean }) {
  const id = useId();
  if (f.type === "slider")
    return (
      <div className="opt">
        <Slider
          label={f.label}
          value={v as number}
          min={f.min}
          max={f.max}
          step={f.step}
          ends={f.ends}
          onChange={set}
          disabled={locked}
        />
      </div>
    );
  if (f.type === "segmented" || f.type === "chips") {
    const C = f.type === "chips" ? Chips : Segmented;
    return (
      <div className="opt">
        <div className="opt-h">
          <span id={id}>{rich(f.label)}</span>
        </div>
        <C
          labelledBy={id}
          value={v as string}
          choices={f.choices as [string, string][]}
          onChange={set}
          disabled={locked}
        />
      </div>
    );
  }
  if (f.type === "toggle")
    return (
      <label className="opt" style={{ display: "flex", alignItems: "center", gap: 12, minHeight: 56 }}>
        <span style={{ flex: 1 }}>
          <span style={{ fontWeight: 500, display: "block" }}>{rich(f.label)}</span>
          {f.hint && <span style={{ color: "var(--ink2)", fontSize: 14 }}>{f.hint}</span>}
        </span>
        <input
          type="checkbox"
          checked={!!v}
          onChange={(e) => set(e.target.checked)}
          disabled={locked}
          className="size-6"
        />
      </label>
    );
  if (f.type === "select")
    return (
      <div className="opt">
        <label className="opt-h" htmlFor={id}>
          {rich(f.label)}
        </label>
        <Select
          id={id}
          label={f.label}
          value={v as string}
          options={f.choices as [string, string][]}
          onChange={set}
          disabled={locked}
        />
      </div>
    );
  if (f.type === "color") {
    const text = String(v ?? "");
    // The native picker speaks #rrggbb only; other notations keep the text and show black.
    const hex = /^#[0-9a-f]{6}$/i.test(text)
      ? text
      : /^#[0-9a-f]{3}$/i.test(text)
        ? `#${[...text.slice(1)].map((c) => c + c).join("")}`
        : "#000000";
    return (
      <div className="opt">
        <label className="opt-h" htmlFor={id}>
          {rich(f.label)}
        </label>
        <div style={{ display: "flex", gap: 8 }}>
          <input
            type="color"
            aria-label={`${rich(f.label)}: pick`}
            value={hex.toLowerCase()}
            onChange={(e) => set(e.target.value)}
            disabled={locked}
            style={{ width: 56, minHeight: 48, padding: 0, border: "none", background: "none" }}
          />
          <input
            id={id}
            className="field mono"
            style={{ flex: 1 }}
            value={text}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            onChange={(e) => set(e.target.value)}
            disabled={locked}
          />
        </div>
      </div>
    );
  }
  if (f.type === "date" || f.type === "time" || f.type === "datetime")
    return (
      <div className="opt">
        <label className="opt-h" htmlFor={id}>
          {rich(f.label)}
        </label>
        <input
          id={id}
          className="field num"
          type={f.type === "datetime" ? "datetime-local" : f.type}
          value={String(v ?? "")}
          onChange={(e) => set(e.target.value)}
          disabled={locked}
        />
      </div>
    );
  if (f.type === "text")
    return (
      <div className="opt">
        <label className="opt-h" htmlFor={id}>
          {rich(f.label)}
        </label>
        {f.multiline ? (
          // A second text to work on (Text Diff's changed version, for one).
          <textarea
            id={id}
            className="field"
            value={String(v ?? "")}
            placeholder={f.placeholder}
            spellCheck={false}
            onChange={(e) => set(e.target.value)}
            disabled={locked}
            aria-describedby={f.hint ? `${id}-h` : undefined}
          />
        ) : (
          <input
            id={id}
            className="field mono"
            type={f.secret ? "password" : undefined}
            autoComplete={f.secret ? "off" : undefined}
            value={String(v ?? "")}
            placeholder={f.placeholder}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            onChange={(e) => set(e.target.value)}
            disabled={locked}
            aria-describedby={f.hint ? `${id}-h` : undefined}
          />
        )}
        {f.hint && (
          <small id={`${id}-h`} style={{ color: "var(--ink2)", display: "block", marginTop: 4 }}>
            {f.hint}
          </small>
        )}
      </div>
    );
  return (
    <NumberField f={f as Extract<OptionField, { type: "number" }>} v={v as number} set={set} locked={locked} id={id} />
  );
}

/** Numbers are typed as text so "1,00" or "" mid-edit never jump; the template sees NaN until valid. */
function NumberField({
  f,
  v,
  set,
  locked,
  id,
}: {
  f: Extract<OptionField, { type: "number" }>;
  v: number;
  set(v: unknown): void;
  locked?: boolean;
  id: string;
}) {
  const [text, setText] = useState(Number.isFinite(v) ? String(v) : "");
  // Follow outside changes (a reset) without fighting the user's own typing.
  const [seen, setSeen] = useState(v);
  if (!Object.is(v, seen)) {
    setSeen(v);
    if (Number.isFinite(v) && parseNum(text) !== v) setText(String(v));
  }
  return (
    <div className="opt">
      <div className="opt-h">
        <label htmlFor={id}>{rich(f.label)}</label>
        {f.unit && <span className="v">{f.unit}</span>}
      </div>
      <input
        id={id}
        className="field num"
        inputMode="decimal"
        value={text}
        disabled={locked}
        onChange={(e) => {
          setText(e.target.value);
          set(parseNum(e.target.value));
        }}
      />
    </div>
  );
}

export async function copyText(text: string) {
  await navigator.clipboard.writeText(text);
  toast("Copied");
}

/** Save text through the system "Save as" (Android) or a download (browser dev). */
export async function saveText(name: string, text: string, mime = "text/plain") {
  if (!inTauri()) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: mime }));
    a.download = name;
    a.click();
    return true;
  }
  const uri = await createDocument(name, mime);
  if (!uri) return false;
  await invoke("write_text_fd", { fd: await openFd(uri, "w"), text });
  toast("Saved", name, showSaved(uri));
  return true;
}

/** Save bytes to Downloads (Android 10+), "Save as" before that, or a download in the browser. */
export async function saveBytes(name: string, data: Uint8Array | ArrayBuffer | Blob | string, mime: string) {
  const bytes = await toBytes(data);
  if (!bytes.length) throw new ToolError("There was nothing to save: the file came out empty.");
  if (!inTauri()) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: mime }));
    a.download = name;
    a.click();
    return true;
  }
  let uri: string | null;
  try {
    uri = await downloadsUri(name, mime);
  } catch (e) {
    if (!String(e).includes("Android 10")) throw e;
    uri = await createDocument(name, mime);
  }
  if (!uri) return false;
  await invoke("write_bytes_fd", bytesBody(bytes), { headers: { fd: String(await openFd(uri, "w")) } });
  toast("Saved", `${name} in ${savedIn()}`, showSaved(uri));
  return true;
}

/** An SVG drawn at `scale` into a PNG. Drawn as an image, so only system fonts are used and no script runs. */
export async function svgToPng(svg: string, scale = 1): Promise<Uint8Array> {
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await img.decode();
  const c = document.createElement("canvas");
  c.width = Math.round(img.naturalWidth * scale);
  c.height = Math.round(img.naturalHeight * scale);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/png"));
  if (!blob) throw new ToolError("The picture couldn't be drawn.");
  return new Uint8Array(await blob.arrayBuffer());
}

/** Save PNG / Save SVG for tools whose result is an SVG picture. */
export function ImageSave({ def, svg, quiet }: { def: AnyDef; svg: string; quiet?: boolean }) {
  const name = def.image!.name;
  const png = async () => {
    try {
      await saveBytes(`${name}.png`, await svgToPng(svg, def.image!.scale ?? 1), "image/png");
    } catch (e) {
      toast("Couldn't save", errorText(e));
    }
  };
  return (
    <>
      <Button icon="save" onClick={() => saveText(`${name}.svg`, svg, "image/svg+xml")}>
        SVG
      </Button>
      <Button variant={quiet ? "secondary" : "primary"} grow={!quiet} icon="save" onClick={png}>
        {quiet ? "PNG" : "Save PNG"}
      </Button>
    </>
  );
}

/** Tools that take this output; tapping one hands the value over. Hidden when nothing fits. */
/** "Continue with this file": the tools that take this result, as a strip of chips. Tapping one hands it over. */
export function SendTo({
  from,
  io,
  value,
  what = "this result",
}: {
  from: string;
  io: IO;
  value: unknown;
  /** What is handed on, for the heading: "Continue with this video". */
  what?: string;
}) {
  const [ids, setIds] = useState<string[]>([]);
  // On Windows the first few, and the rest on request: they are the next step, not the page.
  const [all, setAll] = useState(!PC);
  const ext = Array.isArray(value)
    ? /\.([^.]+)$/.exec((value[0] as { name?: string })?.name ?? "")?.[1]?.toLowerCase()
    : undefined;
  const navigate = useNavigate();
  useEffect(() => {
    let live = true;
    consumersOf(io, from, ext).then((x) => live && setIds(x));
    return () => {
      live = false;
    };
  }, [io, from, ext]);
  if (!ids.length) return null;
  return (
    <Section title={`Continue with ${what}`}>
      <ul className="strip" aria-label={`Tools that take ${what}`}>
        {(all ? ids : ids.slice(0, 8)).map((id) => {
          const t = byId.get(id)!;
          return (
            <li key={id}>
              <button
                type="button"
                className="chip"
                aria-label={`Send to ${t.name}`}
                onClick={async () => {
                  const offer = await sendTo(from, id, io, value);
                  navigate({ to: "/tool/$id", params: { id } });
                  if (offer)
                    toast("Keep this as a pipeline?", `${byId.get(from)!.name} then ${t.name}`, {
                      label: "Save pipeline",
                      run: () => savePipeline(offer.id).then(() => toast("Pipeline saved", "In Library")),
                    });
                }}
              >
                <Icon name={lookOf(t).icon} size={18} />
                {t.name.replace(/\s*\(.*\)\s*$/, "")}
              </button>
            </li>
          );
        })}
        {!all && ids.length > 8 && (
          <li>
            <button type="button" className="chip" onClick={() => setAll(true)}>
              {ids.length - 8} more
            </button>
          </li>
        )}
      </ul>
    </Section>
  );
}

/** Swatches and samples a design tool draws from its result. */
export function Preview({ boxes }: { boxes: PreviewBox[] }) {
  if (!boxes.length) return null;
  const many = boxes.length > 24;
  return (
    <Card>
      <div role="group" aria-label="Preview" style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {boxes.map((b, i) => {
          const inner = b.doc ? (
            // Sandboxed with no permissions: the page can't run script or reach the app.
            <iframe
              sandbox=""
              srcDoc={b.doc}
              title={b.label ?? "Preview"}
              style={{ width: "100%", minHeight: 320, border: 0, borderRadius: 8, background: "#fff", ...b.style }}
            />
          ) : (
            <div
              style={{ minHeight: many ? 56 : 96, borderRadius: 8, display: "grid", placeItems: "center", ...b.style }}
            >
              {b.src ? <img src={b.src} alt={b.label ?? ""} style={{ maxWidth: "100%", maxHeight: "100%" }} /> : b.text}
            </div>
          );
          const body = (
            <>
              <div style={{ borderRadius: 12, ...(b.backdrop ? { padding: 24, ...b.backdrop } : {}) }}>{inner}</div>
              {b.label && (
                <figcaption
                  className="mono"
                  style={{ fontSize: 12, marginTop: 4, color: "var(--ink2)", overflowWrap: "anywhere" }}
                >
                  {b.label}
                </figcaption>
              )}
            </>
          );
          return (
            <figure
              key={i}
              style={{ flex: b.doc ? "1 1 100%" : many ? "0 0 72px" : "1 1 56px", minWidth: 56, margin: 0 }}
            >
              {b.copy ? (
                <button
                  type="button"
                  className="lnk"
                  style={{ display: "block", width: "100%", textAlign: "inherit" }}
                  onClick={() => copyText(b.copy!)}
                  aria-label={`${b.label ?? "Item"}. Tap to copy`}
                >
                  {body}
                </button>
              ) : (
                body
              )}
            </figure>
          );
        })}
      </div>
    </Card>
  );
}

/** A tool's preview, or none when it can't draw this result. */
export function previewOf(def: AnyDef, out: unknown, opts: unknown, input: unknown = null): PreviewBox[] {
  try {
    const boxes = def.preview?.(out, opts, input) ?? [];
    // A picture whose tool draws no preview of its own (the QR code) is shown as it is.
    if (PC && !boxes.length && def.image && typeof out === "string" && out) return [{ src: svgSrc(out), style: {} }];
    return boxes;
  } catch {
    return [];
  }
}
