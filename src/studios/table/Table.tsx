// A table of any size: rows load in pages from the engine as they scroll into view, so the web view only
// ever holds a few hundred. Tap a header to sort, add filters or search, and save the result as CSV.
import { useEffect, useMemo, useRef, useState } from "react";
import { saveFiles } from "../../core/files";
import { fmtInt } from "../../core/format";
import type { FileRef } from "../../core/types";
import { errorText } from "../../templates/common";
import { Button, Card } from "../../ui/kit";
import {
  cacheRef,
  firstRows,
  indexOf,
  OPS,
  PAGE,
  pageOf,
  runQuery,
  type Filter,
  type Opened,
  type Query,
} from "./core";

const ROW = 36;
const VIEW_H = 480;

type View = { src: FileRef; opened: Opened | null; label: string };

export default function Table({ src, name }: { src: FileRef; name: string }) {
  const [head, setHead] = useState<string[]>([]);
  const [meta, setMeta] = useState("");
  const [base, setBase] = useState<View | null>(null);
  const [view, setView] = useState<View | null>(null);
  const [pages, setPages] = useState<Map<number, string[][]>>(new Map());
  const [top, setTop] = useState(0);
  const [q, setQ] = useState<Query>({ filters: [], sort: null, search: "" });
  const [draft, setDraft] = useState<Filter>({ col: 0, op: "contains", value: "" });
  const [picked, setPicked] = useState<number | null>(null);
  const [busy, setBusy] = useState<string | null>("Opening…");
  const [err, setErr] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const loading = useRef(new Set<string>());
  const box = useRef<HTMLDivElement>(null);

  // Open: the first rows at once, then the whole file is counted and indexed.
  useEffect(() => {
    // The component is keyed by file, so it starts fresh for each one.
    const stop = new AbortController();
    void (async () => {
      try {
        const first = await firstRows(src, stop.signal);
        setHead(first.meta!.head);
        setPages(new Map([[0, first.rows]]));
        setMeta(`${first.meta!.encoding} · ${sepName(first.meta!.delim)}`);
        setView({ src, opened: null, label: "" });
        setBusy("Counting rows…");
        const o = await indexOf(src, stop.signal);
        const v = { src: o.copy ? cacheRef(o.copy, name) : src, opened: o, label: "" };
        setBase(v);
        setView(v);
        setBusy(null);
      } catch (e) {
        if (!stop.signal.aborted) {
          setErr(errorText(e));
          setBusy(null);
        }
      }
    })();
    return () => stop.abort();
  }, [src, name]);

  const total = view?.opened?.rows ?? pages.get(0)?.length ?? 0;
  const first = Math.max(0, Math.floor(top / ROW) - 10);
  const last = Math.min(total, Math.ceil((top + VIEW_H) / ROW) + 10);

  // Fetch the pages the visible rows are on.
  useEffect(() => {
    const o = view?.opened;
    if (!view || !o) return;
    for (let p = Math.floor(first / PAGE); p <= Math.floor(Math.max(first, last - 1) / PAGE); p++) {
      const key = `${o.index}|${p}`;
      if (pages.has(p) || loading.current.has(key)) continue;
      loading.current.add(key);
      void pageOf(view.src, o, p)
        .then((rows) => setPages((m) => new Map(m).set(p, rows)))
        .catch((e: unknown) => setErr(errorText(e)))
        .finally(() => loading.current.delete(key));
    }
  }, [view, first, last, pages]);

  const widths = useMemo(() => {
    const sample = pages.get(0) ?? [];
    return head.map((h, i) =>
      Math.min(32, Math.max(6, h.length + 2, ...sample.slice(0, 100).map((r) => (r[i] ?? "").length + 1))),
    );
  }, [head, pages]);

  const apply = async (next: Query) => {
    if (!base?.opened) return;
    setQ(next);
    setPicked(null);
    if (!next.filters.length && !next.sort && !next.search.trim()) {
      setPages(new Map());
      setView(base);
      return;
    }
    setBusy("Filtering…");
    setErr(null);
    try {
      const o = await runQuery(base.src, next);
      setPages(new Map());
      box.current?.scrollTo(0, 0);
      setTop(0);
      setView({ src: cacheRef(o.copy!, name), opened: o, label: "result" });
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(null);
    }
  };

  const tapHead = (i: number) => {
    const s = q.sort;
    const sort: Query["sort"] = !s || s[0] !== i ? [i, false] : !s[1] ? [i, true] : null;
    void apply({ ...q, sort });
  };

  const save = async () => {
    const o = view?.opened;
    if (!o) return;
    const path = o.copy ?? view.src.path;
    if (!path) return setNote("This is the file as you picked it; there's nothing new to save.");
    const stem = name.replace(/\.[^.]+$/, "");
    const n = await saveFiles([{ path, name: `${stem}${view.label ? "-filtered" : ""}.csv`, mime: "text/csv" }]);
    setNote(n ? `Saved ${stem}${view.label ? "-filtered" : ""}.csv to Downloads.` : "Not saved.");
  };

  const row = (i: number) => pages.get(Math.floor(i / PAGE))?.[i % PAGE];
  const shown = picked !== null ? row(picked) : undefined;

  return (
    <>
      <Card>
        <p className="what" role="status">
          {view?.opened
            ? `${view.label ? `${fmtInt(view.opened.rows)} of ${fmtInt(base?.opened?.rows ?? 0)}` : fmtInt(view.opened.rows)} rows · ${fmtInt(head.length)} columns · ${meta}`
            : (busy ?? "")}
        </p>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
          <input
            className="input"
            style={{ flex: "1 1 180px" }}
            placeholder="Search every column"
            aria-label="Search every column"
            value={q.search}
            onChange={(e) => setQ({ ...q, search: e.target.value })}
            onKeyDown={(e) => e.key === "Enter" && void apply(q)}
          />
          <Button disabled={!!busy || !base} onClick={() => void apply(q)}>
            Search
          </Button>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
          <select
            className="input"
            style={{ width: "auto", maxWidth: 160 }}
            aria-label="Column"
            value={draft.col}
            onChange={(e) => setDraft({ ...draft, col: Number(e.target.value) })}
          >
            {head.map((h, i) => (
              <option key={i} value={i}>
                {h || `Column ${i + 1}`}
              </option>
            ))}
          </select>
          <select
            className="input"
            style={{ width: "auto" }}
            aria-label="Test"
            value={draft.op}
            onChange={(e) => setDraft({ ...draft, op: e.target.value })}
          >
            {OPS.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
          {!draft.op.endsWith("empty") && (
            <input
              className="input"
              style={{ flex: "1 1 100px" }}
              aria-label="Value"
              value={draft.value}
              onChange={(e) => setDraft({ ...draft, value: e.target.value })}
            />
          )}
          <Button disabled={!!busy || !base} onClick={() => void apply({ ...q, filters: [...q.filters, draft] })}>
            Add filter
          </Button>
        </div>
        {(q.filters.length > 0 || q.sort) && (
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
            {q.filters.map((f, i) => (
              <Button
                key={i}
                onClick={() => void apply({ ...q, filters: q.filters.filter((_, k) => k !== i) })}
                aria-label="Remove filter"
              >
                {head[f.col]} {OPS.find(([v]) => v === f.op)?.[1]} {f.op.endsWith("empty") ? "" : `"${f.value}"`} ✕
              </Button>
            ))}
            {q.sort && (
              <Button onClick={() => void apply({ ...q, sort: null })} aria-label="Remove sort">
                Sorted by {head[q.sort[0]]} {q.sort[1] ? "↓" : "↑"} ✕
              </Button>
            )}
          </div>
        )}
      </Card>
      {err && (
        <p className="err-inline" role="alert">
          {err}
        </p>
      )}
      {note && <p className="what">{note}</p>}
      {shown && (
        <Card>
          <p className="what">Row {fmtInt((picked ?? 0) + 1)}</p>
          <dl style={{ display: "grid", gridTemplateColumns: "minmax(80px, 40%) 1fr", gap: "4px 12px", margin: 0 }}>
            {head.map((h, i) => (
              <div key={i} style={{ display: "contents" }}>
                <dt className="what" style={{ overflowWrap: "anywhere" }}>
                  {h}
                </dt>
                <dd style={{ margin: 0, overflowWrap: "anywhere", userSelect: "text" }}>{shown[i] ?? ""}</dd>
              </div>
            ))}
          </dl>
        </Card>
      )}
      <div
        ref={box}
        role="grid"
        aria-rowcount={total + 1}
        aria-colcount={head.length}
        onScroll={(e) => setTop(e.currentTarget.scrollTop)}
        style={{
          height: VIEW_H,
          overflow: "auto",
          border: "1px solid var(--line2)",
          borderRadius: 12,
          background: "var(--card)",
          position: "relative",
          fontVariantNumeric: "tabular-nums",
        }}
      >
        <div style={{ minWidth: "100%", width: "max-content" }}>
          <div
            role="row"
            style={{
              display: "flex",
              position: "sticky",
              top: 0,
              zIndex: 1,
              background: "var(--raised, var(--card))",
              borderBottom: "1px solid var(--line2)",
            }}
          >
            <div style={cellStyle(5, true)}>#</div>
            {head.map((h, i) => (
              <button
                key={i}
                role="columnheader"
                aria-sort={q.sort?.[0] === i ? (q.sort[1] ? "descending" : "ascending") : "none"}
                disabled={!base}
                onClick={() => tapHead(i)}
                style={{
                  ...cellStyle(widths[i] ?? 8, true),
                  textAlign: "left",
                  border: 0,
                  background: "none",
                  font: "inherit",
                  fontWeight: 600,
                  color: "var(--ink)",
                }}
              >
                {h || `Column ${i + 1}`} {q.sort?.[0] === i ? (q.sort[1] ? "↓" : "↑") : ""}
              </button>
            ))}
          </div>
          <div style={{ height: total * ROW, position: "relative" }}>
            {Array.from({ length: Math.max(0, last - first) }, (_, k) => {
              const i = first + k;
              const r = row(i);
              return (
                <div
                  key={i}
                  role="row"
                  aria-rowindex={i + 2}
                  onClick={() => setPicked(picked === i ? null : i)}
                  style={{
                    display: "flex",
                    position: "absolute",
                    top: i * ROW,
                    left: 0,
                    right: 0,
                    height: ROW,
                    borderBottom: "1px solid var(--line)",
                    background: picked === i ? "var(--line)" : undefined,
                  }}
                >
                  <div style={{ ...cellStyle(5, false), color: "var(--ink3)" }}>{i + 1}</div>
                  {head.map((_, c) => (
                    <div key={c} role="gridcell" style={cellStyle(widths[c] ?? 8, false)}>
                      {r ? (r[c] ?? "") : c === 0 ? "…" : ""}
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
        <Button disabled={!view?.opened || !!busy} onClick={() => void save()}>
          {view?.label ? "Save result as CSV" : "Save as UTF-8 CSV"}
        </Button>
        {busy && base && <span className="what">{busy}</span>}
      </div>
    </>
  );
}

const sepName = (d: string) => ({ ",": "comma", ";": "semicolon", "\t": "tab", "|": "pipe" })[d] ?? d;

const cellStyle = (ch: number, head: boolean): React.CSSProperties => ({
  width: `${ch}ch`,
  minWidth: `${ch}ch`,
  padding: "0 8px",
  lineHeight: `${ROW}px`,
  height: ROW,
  whiteSpace: "nowrap",
  overflow: "hidden",
  textOverflow: "ellipsis",
  fontSize: 14,
  cursor: head ? "pointer" : "default",
});
