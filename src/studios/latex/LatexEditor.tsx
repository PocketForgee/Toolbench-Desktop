// LaTeX Editor: write a document in a LaTeX subset (src/studios/latex/tex.ts), see it laid out as you type, and
// save it as a PDF the engine lays out (job "doc-pdf"). The draft is kept on this device.
import { useDeferredValue, useMemo, useState } from "react";
import { saveFiles } from "../../core/files";
import { runJob } from "../../core/jobs";
import type { PdfDoc } from "../../core/pdfdoc";
import { ActionBar } from "../../shell/frame";
import { About, errorText, type AnyDef } from "../../templates/common";
import { Button, Card, Segmented } from "../../ui/kit";
import { SAMPLE } from "./sample";
import { texToDoc } from "./tex";

const KEY = "latex-editor:draft";

const PREVIEW_CSS = `
.tex{font:16px/1.55 Georgia,'Noto Serif',serif;color:#1b1b1b;background:#fff;padding:24px;border-radius:8px;overflow-wrap:anywhere}
.tex h1{font-size:1.6em;text-align:center;margin:.2em 0}.tex .c{text-align:center;margin:.2em 0}.tex .au{font-size:1.1em}
.tex h2{font-size:1.25em;margin:1.2em 0 .4em}.tex h3{font-size:1.08em;margin:1em 0 .3em}.tex h4{font-size:1em}
.tex .m{font-style:italic;white-space:nowrap}.tex .dm{display:flex;justify-content:center;position:relative;margin:.6em 0}
.tex .dm .no{position:absolute;right:0;font-style:normal}.tex table{border-collapse:collapse;margin:.6em auto}
.tex td,.tex th{padding:3px 10px}.tex table.ruled td,.tex table.ruled th{border:1px solid #999}
.tex blockquote{margin:.6em 2em;color:#444}.tex pre{background:#f2f2f2;padding:8px;white-space:pre-wrap;font-size:.85em}
.tex .abs{margin:1em 3em;text-align:center}.tex .abs p{text-align:justify;font-size:.95em}.tex .fn{font-size:.85em}
.tex hr.pb{border:0;border-top:2px dashed #bbb;margin:1.5em 0}.tex .cap{font-size:.92em}`;

export default function LatexEditor({ def }: { def: AnyDef }) {
  const [src, setSrc] = useState(() => localStorage.getItem(KEY) ?? SAMPLE);
  const [view, setView] = useState<"both" | "write" | "preview">("both");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const today = new Date().toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });
  const shown = useDeferredValue(src);
  const out = useMemo(() => texToDoc(shown, today), [shown, today]);

  const edit = (v: string) => {
    setSrc(v);
    localStorage.setItem(KEY, v);
  };
  const save = async () => {
    setBusy(true);
    setErr(null);
    setMsg(null);
    try {
      const o = texToDoc(src, today);
      if (!o.blocks.length) throw new Error("There's nothing to print yet. Write some text first.");
      const doc: PdfDoc = {
        name: (o.title || "document").replace(/[\\/:*?"<>|]+/g, "").slice(0, 80) || "document",
        page: o.paper,
        marginMm: 25,
        title: o.title,
        footer: "{page}",
        blocks: o.blocks,
      };
      const r = await runJob("doc-pdf", { files: [] }, { docs: [doc] }, new AbortController().signal);
      if (r.errors.length) throw new Error(r.errors[0]![1]);
      const n = await saveFiles(r.outputs);
      setMsg(n ? `Saved ${r.outputs[0]!.name} to Downloads.` : "Not saved.");
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <main className="main screen" style={{ paddingBottom: 200 }}>
        <About def={def} />
        <Card>
          <Segmented<"both" | "write" | "preview">
            label="Show"
            value={view}
            choices={[
              ["both", "Both"],
              ["write", "Write"],
              ["preview", "Preview"],
            ]}
            onChange={setView}
          />
          {out.skipped.length > 0 && (
            <p className="what" role="status">
              Not supported here, left out: {out.skipped.join(", ")}
            </p>
          )}
        </Card>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 12 }}>
          {view !== "preview" && (
            <textarea
              className="input"
              aria-label="LaTeX source"
              spellCheck={false}
              value={src}
              onChange={(e) => edit(e.target.value)}
              style={{
                flex: "1 1 320px",
                minHeight: "60vh",
                fontFamily: "ui-monospace, 'Cascadia Mono', Consolas, monospace",
                fontSize: 14,
                lineHeight: 1.5,
                whiteSpace: "pre",
                overflow: "auto",
              }}
            />
          )}
          {view !== "write" && (
            <div style={{ flex: "1 1 320px", minWidth: 0 }}>
              <style>{PREVIEW_CSS}</style>
              {/* Built from escaped text and our own tags only (tex.ts). */}
              <div className="tex" aria-label="Preview" dangerouslySetInnerHTML={{ __html: out.html }} />
            </div>
          )}
        </div>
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
      </main>
      <ActionBar>
        <Button onClick={() => edit(SAMPLE)}>Sample</Button>
        <Button variant="primary" grow disabled={busy} onClick={() => void save()}>
          {busy ? "Making PDF…" : "Save PDF"}
        </Button>
      </ActionBar>
    </>
  );
}
