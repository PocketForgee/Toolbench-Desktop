// PDF Form Filler: reads the form's own fields and shows them as a plain form, with the page beside it so you
// can see which box is which. Fill, optionally flatten (no longer editable), and save.
import { useRef, useState } from "react";
import { ActionBar } from "../../shell/frame";
import { useOpener } from "../../shell/opener";
import { useUnsaved } from "../../shell/unsaved";
import { About, errorText, type AnyDef } from "../../templates/common";
import { Button, Card, Select } from "../../ui/kit";
import { openPdf, pdfJob, NOT_SAVED, saveResult, type FieldInfo, type Opened } from "./core";
import Page, { useWidth } from "./Page";

/** The choices a field offers: a radio group's buttons by their on-names, a list's options. */
export const choicesOf = (f: FieldInfo) =>
  f.kind === "radio" ? [...new Set(f.widgets.map((w) => w.on).filter(Boolean))] : f.options;

const truthy = (v: string) => /^(yes|on|true|1|x)$/i.test(v.trim()) || (v !== "" && v !== "Off" && v !== "off");

export default function FormFill({ def }: { def: AnyDef }) {
  const [doc, setDoc] = useState<Opened | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [flatten, setFlatten] = useState(false);
  const [focus, setFocus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const host = useRef<HTMLDivElement>(null);
  const width = useWidth(host);

  const { kept, free } = useUnsaved(values, !!doc);
  const open = async () => {
    setErr(null);
    setMsg(null);
    try {
      const [d] = await openPdf();
      if (!d || !(await free())) return;
      setDoc(d);
      const start = Object.fromEntries(d.map.fields.map((f) => [f.name, f.value]));
      setValues(start);
      kept(start);
      if (!d.map.fields.length)
        setErr("This PDF has no form fields. Use PDF Form Builder to add some, or PDF Editor to type on it.");
    } catch (e) {
      setErr(errorText(e));
    }
  };
  useOpener(open);

  const save = async () => {
    if (!doc) return;
    setBusy(true);
    setErr(null);
    setMsg(null);
    try {
      const fields = Object.fromEntries(
        doc.map.fields
          .filter((f) => !f.readonly)
          .map((f) => [
            f.name,
            f.kind === "check" ? (truthy(values[f.name] ?? "") ? "Yes" : "Off") : (values[f.name] ?? ""),
          ]),
      );
      const r = await pdfJob([doc.file], { op: "fill", values: fields, flatten });
      const said = await saveResult(r);
      if (said !== NOT_SAVED) kept();
      setMsg(`${r.text ? `${r.text} ` : ""}${said}`);
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const set = (k: string, v: string) => setValues({ ...values, [k]: v });
  const field = (f: FieldInfo) => {
    const v = values[f.name] ?? "";
    const common = { disabled: f.readonly, onFocus: () => setFocus(f.name), "aria-label": f.name };
    switch (f.kind) {
      case "check":
        return (
          <label key={f.name} className="field" style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <input
              type="checkbox"
              checked={truthy(v)}
              onChange={(e) => set(f.name, e.target.checked ? "Yes" : "Off")}
              {...common}
            />
            <span>{f.name}</span>
          </label>
        );
      case "radio":
      case "choice":
        return (
          <label key={f.name} className="field">
            <span>{f.name}</span>
            <Select
              label={f.name}
              value={v}
              options={[["", "None"], ...choicesOf(f).map((o): [string, string] => [o, o])]}
              onChange={(x) => set(f.name, x)}
              disabled={common.disabled}
              onFocus={common.onFocus}
            />
          </label>
        );
      case "signature":
        return (
          <p key={f.name} className="what">
            {f.name}: a signature box. Use Sign PDF to sign it.
          </p>
        );
      default:
        return (
          <label key={f.name} className="field">
            <span>{f.name}</span>
            {f.multiline ? (
              <textarea
                className="input"
                rows={3}
                value={v}
                onChange={(e) => set(f.name, e.target.value)}
                {...common}
              />
            ) : (
              <input className="input" value={v} onChange={(e) => set(f.name, e.target.value)} {...common} />
            )}
          </label>
        );
    }
  };

  // Pages that hold fields, with the focused field's boxes marked.
  const pages = doc
    ? [...new Set(doc.map.fields.flatMap((f) => f.widgets.map((w) => w.page)))].sort((a, b) => a - b)
    : [];
  return (
    <>
      <main className="main screen">
        <About def={def} hide={!!doc} />
        {doc && doc.map.fields.length > 0 && (
          <Card>
            <p className="what">
              {doc.file.name} · {doc.map.fields.length} {doc.map.fields.length === 1 ? "field" : "fields"}
            </p>
            {doc.map.fields.map(field)}
            <label className="field" style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <input type="checkbox" checked={flatten} onChange={(e) => setFlatten(e.target.checked)} />
              <span>Flatten: the answers become part of the page and can't be changed</span>
            </label>
          </Card>
        )}
        {msg && (
          <p className="what" role="status">
            {msg}
          </p>
        )}
        {err && (
          <p className="err-inline" role="alert">
            {err}
          </p>
        )}
        <div ref={host} style={{ width: "100%" }} />
        {doc && width > 0 && (
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12 }}>
            {pages.map((p) => (
              <Page
                key={p}
                file={doc.file}
                page={p}
                size={doc.map.pages[p - 1]!}
                width={Math.min(width, 800)}
                eager={p === pages[0]}
                label={`Page ${p}`}
                overlay={doc.map.fields.flatMap((f) =>
                  f.widgets
                    .filter((w) => w.page === p)
                    .map((w, i) => (
                      <rect
                        key={`${f.name}-${i}`}
                        x={w.rect[0]}
                        y={w.rect[1]}
                        width={w.rect[2]}
                        height={w.rect[3]}
                        fill={f.name === focus ? "#1f6feb" : "#ffd400"}
                        fillOpacity={f.name === focus ? 0.3 : 0.15}
                        stroke={f.name === focus ? "#1f6feb" : "none"}
                        onClick={() => {
                          setFocus(f.name);
                          document.querySelector<HTMLElement>(`[aria-label="${CSS.escape(f.name)}"]`)?.focus();
                        }}
                        style={{ cursor: "pointer" }}
                      />
                    )),
                )}
              />
            ))}
          </div>
        )}
      </main>
      <ActionBar>
        <Button variant={doc ? "secondary" : "primary"} grow={!doc} onClick={() => void open()}>
          {doc ? "Other PDF" : "Open a PDF form"}
        </Button>
        {doc && doc.map.fields.length > 0 && (
          <Button variant="primary" grow disabled={busy} onClick={() => void save()}>
            {busy ? "Saving…" : "Save filled PDF"}
          </Button>
        )}
      </ActionBar>
    </>
  );
}
