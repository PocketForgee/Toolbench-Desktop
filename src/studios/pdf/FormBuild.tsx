// PDF Form Builder: drag boxes on a page to add real form fields (text, long text, tick box, list), name them,
// and save a PDF that any PDF app can fill.
import { useRef, useState, type PointerEvent } from "react";
import { ActionBar } from "../../shell/frame";
import { useOpener } from "../../shell/opener";
import { useUnsaved } from "../../shell/unsaved";
import { About, errorText, type AnyDef } from "../../templates/common";
import { Button, Card, Chips } from "../../ui/kit";
import { openPdf, pdfJob, pointIn, NOT_SAVED, saveResult, type Opened, type Rect } from "./core";
import Page, { useWidth } from "./Page";

type Kind = "text" | "multiline" | "check" | "choice";
export type NewField = { page: number; kind: Kind; name: string; rect: Rect; options: string[] };

const LABEL: Record<Kind, string> = { text: "Text", multiline: "Long text", check: "Tick box", choice: "List" };

/** A name not yet used: "Text 3". */
export function nextName(kind: Kind, used: string[]) {
  let i = 1;
  while (used.includes(`${LABEL[kind]} ${i}`)) i++;
  return `${LABEL[kind]} ${i}`;
}

export default function FormBuild({ def }: { def: AnyDef }) {
  const [doc, setDoc] = useState<Opened | null>(null);
  const [page, setPage] = useState(1);
  const [kind, setKind] = useState<Kind>("text");
  const [fields, setFields] = useState<NewField[]>([]);
  const [draft, setDraft] = useState<Rect | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const start = useRef<[number, number] | null>(null);
  const host = useRef<HTMLDivElement>(null);
  const width = useWidth(host);
  const size = doc?.map.pages[page - 1];

  const { kept, free } = useUnsaved(fields, fields.length > 0);
  const open = async () => {
    setErr(null);
    setMsg(null);
    try {
      const [d] = await openPdf();
      if (!d || !(await free())) return;
      setDoc(d);
      setPage(1);
      setFields([]);
    } catch (e) {
      setErr(errorText(e));
    }
  };
  useOpener(open);

  const down = (e: PointerEvent<SVGSVGElement>) => {
    if (!size) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    start.current = pointIn(e, e.currentTarget, size);
    setDraft([...start.current, 0, 0]);
  };
  const move = (e: PointerEvent<SVGSVGElement>) => {
    if (!size || !start.current) return;
    const p = pointIn(e, e.currentTarget, size);
    const [sx, sy] = start.current;
    setDraft([Math.min(sx, p[0]), Math.min(sy, p[1]), Math.abs(p[0] - sx), Math.abs(p[1] - sy)]);
  };
  const up = () => {
    const s = start.current;
    start.current = null;
    if (!draft || !s || !size) return setDraft(null);
    let r = draft;
    // A tap makes a field of the usual size there.
    if (r[2] < 8 || r[3] < 8) {
      const [w, h] = kind === "check" ? [14, 14] : kind === "multiline" ? [220, 60] : [180, 20];
      r = [s[0], s[1], w, h];
    }
    if (kind === "check") r = [r[0], r[1], Math.min(r[2], r[3]), Math.min(r[2], r[3])];
    r = [Math.max(0, Math.min(r[0], size.w - r[2])), Math.max(0, Math.min(r[1], size.h - r[3])), r[2], r[3]];
    const names = [...fields.map((f) => f.name), ...(doc?.map.fields.map((f) => f.name) ?? [])];
    setFields([
      ...fields,
      {
        page,
        kind,
        name: nextName(kind, names),
        rect: r.map((v) => Math.round(v * 10) / 10) as Rect,
        options: kind === "choice" ? ["Yes", "No"] : [],
      },
    ]);
    setDraft(null);
  };

  const edit = (i: number, f: Partial<NewField>) => setFields(fields.map((x, k) => (k === i ? { ...x, ...f } : x)));
  const save = async () => {
    if (!doc || !fields.length) return;
    const names = fields.map((f) => f.name.trim());
    if (names.some((n) => !n)) return setErr("Every field needs a name.");
    if (new Set(names).size < names.length) return setErr("Two fields have the same name. Give each its own.");
    setBusy(true);
    setErr(null);
    setMsg(null);
    try {
      const r = await pdfJob([doc.file], {
        op: "addFields",
        fields: fields.map((f) => ({
          ...f,
          name: f.name.trim(),
          options: f.options.map((o) => o.trim()).filter(Boolean),
          size: 0,
        })),
      });
      const said = await saveResult(r);
      if (said !== NOT_SAVED) kept();
      setMsg(said);
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const n = doc?.map.pages.length ?? 0;
  return (
    <>
      <main className="main screen">
        <About def={def} hide={!!doc} />
        {doc && (
          <Card>
            <Chips<Kind>
              value={kind}
              choices={(Object.keys(LABEL) as Kind[]).map((k) => [k, LABEL[k]])}
              onChange={setKind}
            />
            <p className="what">Drag a box on the page where the field goes, or tap for the usual size.</p>
            {fields.map((f, i) => (
              <div key={i} style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginTop: 6 }}>
                <span className="what num" style={{ minWidth: 72 }}>
                  p{f.page} · {LABEL[f.kind]}
                </span>
                <input
                  className="input"
                  style={{ flex: "1 1 140px" }}
                  value={f.name}
                  aria-label={`Name of field ${i + 1}`}
                  onChange={(e) => edit(i, { name: e.target.value })}
                />
                {f.kind === "choice" && (
                  <input
                    className="input"
                    style={{ flex: "2 1 180px" }}
                    value={f.options.join(", ")}
                    aria-label={`Choices of field ${i + 1}, separated by commas`}
                    placeholder="Choices, separated by commas"
                    onChange={(e) => edit(i, { options: e.target.value.split(",") })}
                  />
                )}
                <Button
                  variant="danger"
                  aria-label={`Delete field ${f.name}`}
                  onClick={() => setFields(fields.filter((_, k) => k !== i))}
                >
                  Delete
                </Button>
              </div>
            ))}
            {doc.map.fields.length > 0 && (
              <p className="what">This PDF already has {doc.map.fields.length} fields; they stay as they are.</p>
            )}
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
        {doc && size && width > 0 && (
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
            <Page
              key={page}
              file={doc.file}
              page={page}
              size={size}
              width={Math.min(width, 900)}
              eager
              svg={{
                onPointerDown: down,
                onPointerMove: move,
                onPointerUp: up,
                onPointerCancel: () => setDraft(null),
                style: { touchAction: "none", cursor: "crosshair" },
              }}
              overlay={
                <>
                  {doc.map.fields.flatMap((f) =>
                    f.widgets
                      .filter((w) => w.page === page)
                      .map((w, i) => (
                        <rect
                          key={`${f.name}${i}`}
                          x={w.rect[0]}
                          y={w.rect[1]}
                          width={w.rect[2]}
                          height={w.rect[3]}
                          fill="#888"
                          fillOpacity={0.15}
                        />
                      )),
                  )}
                  {fields
                    .filter((f) => f.page === page)
                    .map((f, i) => (
                      <g key={i}>
                        <rect
                          x={f.rect[0]}
                          y={f.rect[1]}
                          width={f.rect[2]}
                          height={f.rect[3]}
                          fill="#1f6feb"
                          fillOpacity={0.12}
                          stroke="#1f6feb"
                          strokeWidth={1}
                        />
                        <text
                          x={f.rect[0] + 2}
                          y={f.rect[1] - 2}
                          fontSize={7}
                          fill="#1f6feb"
                          fontFamily="Inter, sans-serif"
                        >
                          {f.name}
                        </text>
                      </g>
                    ))}
                  {draft && (
                    <rect
                      x={draft[0]}
                      y={draft[1]}
                      width={draft[2]}
                      height={draft[3]}
                      fill="none"
                      stroke="#1f6feb"
                      strokeDasharray="4 3"
                    />
                  )}
                </>
              }
            />
            {n > 1 && (
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <Button disabled={page <= 1} onClick={() => setPage(page - 1)}>
                  Previous page
                </Button>
                <span className="what num">
                  {page} / {n}
                </span>
                <Button disabled={page >= n} onClick={() => setPage(page + 1)}>
                  Next page
                </Button>
              </div>
            )}
          </div>
        )}
      </main>
      <ActionBar>
        <Button variant={doc ? "secondary" : "primary"} grow={!doc} onClick={() => void open()}>
          {doc ? "Other PDF" : "Open a PDF"}
        </Button>
        {doc && (
          <Button variant="primary" grow disabled={busy || !fields.length} onClick={() => void save()}>
            {busy ? "Saving…" : `Save with ${fields.length} ${fields.length === 1 ? "field" : "fields"}`}
          </Button>
        )}
      </ActionBar>
    </>
  );
}
