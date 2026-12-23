// Page Organizer and PDF Studio: every page as a thumbnail. Drag a page by its handle to move it, or select
// pages to turn, copy, delete or move them; add blank pages. PDF Studio takes several PDFs into one set and
// can save just the selected pages.
import { useRef, useState, type PointerEvent } from "react";
import { ActionBar } from "../../shell/frame";
import { useOpener } from "../../shell/opener";
import { useUnsaved } from "../../shell/unsaved";
import { About, errorText, type AnyDef } from "../../templates/common";
import { Button, Card } from "../../ui/kit";
import { asRef, moveItem, openPdf, pdfJob, NOT_SAVED, saveResult, type Opened } from "./core";
import Page from "./Page";
import { pageScroller } from "../../core/page";

/** One page in the set: from source `src`, its page (0 = blank), turned `turn` degrees. */
export type Tile = { key: number; src: number; page: number; turn: number };

let seq = 0;
export const tilesOf = (src: number, pages: number): Tile[] =>
  Array.from({ length: pages }, (_, i) => ({ key: ++seq, src, page: i + 1, turn: 0 }));

/** The arrange list for one merged file: pages counted on from each earlier source. */
export function arrangeList(tiles: Tile[], counts: number[]) {
  const offset = counts.map((_, i) => counts.slice(0, i).reduce((a, b) => a + b, 0));
  return tiles.map((t) => ({ page: t.page ? offset[t.src]! + t.page : 0, turn: t.turn }));
}

export default function Organizer({ def }: { def: AnyDef }) {
  const multi = def.id === "pdf-studio";
  const [docs, setDocs] = useState<Opened[]>([]);
  const [tiles, setTiles] = useState<Tile[]>([]);
  const [sel, setSel] = useState<Set<number>>(new Set());
  const [drag, setDrag] = useState<{ from: number; over: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const grid = useRef<HTMLDivElement>(null);
  const thumb = window.innerWidth < 600 ? 96 : 132;

  const { kept, free } = useUnsaved(tiles, tiles.length > 0);
  const add = async (fresh: boolean) => {
    setErr(null);
    setMsg(null);
    try {
      const got = await openPdf(multi);
      if (!got.length || (fresh && !(await free()))) return;
      const base = fresh ? [] : docs;
      setDocs([...base, ...got]);
      const more = got.flatMap((d, k) => tilesOf(base.length + k, d.map.pages.length));
      setTiles(fresh ? more : [...tiles, ...more]);
      if (fresh) kept(more);
      if (fresh) setSel(new Set());
    } catch (e) {
      setErr(errorText(e));
    }
  };
  useOpener(() => add(!docs.length));

  const chosen = (t: Tile) => sel.has(t.key);
  const edit = (f: (t: Tile) => Tile[]) => setTiles(tiles.flatMap((t) => (chosen(t) ? f(t) : [t])));
  const turn = (d: number) => edit((t) => [{ ...t, turn: (t.turn + d + 360) % 360 }]);
  const remove = () => {
    if (tiles.every(chosen)) return setErr("That's every page. A PDF needs at least one.");
    edit(() => []);
    setSel(new Set());
  };
  const copy = () => edit((t) => [t, { ...t, key: ++seq }]);
  const blank = () => {
    const at = sel.size ? Math.max(...tiles.map((t, i) => (chosen(t) ? i : -1))) + 1 : tiles.length;
    const next = tiles.slice();
    next.splice(at, 0, { key: ++seq, src: 0, page: 0, turn: 0 });
    setTiles(next);
  };
  const shift = (d: number) => {
    // Selected pages move one place together, keeping their order.
    let next = tiles.slice();
    const idx = next.map((t, i) => (chosen(t) ? i : -1)).filter((i) => i >= 0);
    for (const i of d < 0 ? idx : idx.reverse()) {
      const j = i + d;
      if (j < 0 || j >= next.length || chosen(next[j]!)) continue;
      next = moveItem(next, i, j);
    }
    setTiles(next);
  };

  // Dragging by the handle: the tile under the finger is where it lands.
  const over = (e: PointerEvent) => {
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-tile]");
    return el ? Number(el.dataset.tile) : null;
  };
  const down = (e: PointerEvent<HTMLButtonElement>, i: number) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({ from: i, over: i });
  };
  const move = (e: PointerEvent) => {
    if (!drag) return;
    const o = over(e);
    if (o != null && o !== drag.over) setDrag({ ...drag, over: o });
    // Near the screen's top or bottom, scroll on.
    if (e.clientY < 80) pageScroller().scrollBy(0, -12);
    else if (e.clientY > window.innerHeight - 160) pageScroller().scrollBy(0, 12);
  };
  const up = () => {
    if (drag) setTiles(moveItem(tiles, drag.from, drag.over));
    setDrag(null);
  };

  const save = async (only: boolean) => {
    if (!docs.length) return;
    const list = only ? tiles.filter(chosen) : tiles;
    if (!list.length) return setErr("Select the pages to save first.");
    setBusy(true);
    setErr(null);
    setMsg(null);
    try {
      let file = docs[0]!.file;
      const used = [...new Set(list.filter((t) => t.page).map((t) => t.src))];
      let counts = docs.map((d) => d.map.pages.length);
      let tl = list;
      if (used.length > 1 || (used[0] ?? 0) > 0) {
        // Several sources: merge the ones used, then arrange the merged file.
        const srcs = used.length ? used : [0];
        const merged =
          srcs.length > 1
            ? asRef(
                (
                  await pdfJob(
                    srcs.map((s) => docs[s]!.file),
                    { op: "merge", name: `${docs[0]!.file.name.replace(/\.pdf$/i, "")}-set` },
                  )
                ).outputs[0]!,
              )
            : docs[srcs[0]!]!.file;
        file = merged;
        counts = srcs.map((s) => docs[s]!.map.pages.length);
        tl = list.map((t) => ({ ...t, src: t.page ? srcs.indexOf(t.src) : 0 }));
      }
      const r = await pdfJob([file], { op: "arrange", pages: arrangeList(tl, counts) });
      const said = await saveResult(r);
      if (said !== NOT_SAVED && !only) kept();
      setMsg(said);
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const shown = drag ? moveItem(tiles, drag.from, drag.over) : tiles;
  return (
    <>
      <main className="main screen">
        <About def={def} hide={tiles.length > 0} />
        {tiles.length > 0 && (
          <Card>
            <p className="what" role="status">
              {tiles.length} {tiles.length === 1 ? "page" : "pages"}
              {multi && docs.length > 1 ? ` from ${docs.length} PDFs` : ""} · {sel.size} selected. Tap pages to select;
              drag ⠿ to move one.
            </p>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <Button disabled={!sel.size} onClick={() => turn(-90)}>
                Turn left
              </Button>
              <Button disabled={!sel.size} onClick={() => turn(90)}>
                Turn right
              </Button>
              <Button disabled={!sel.size} onClick={() => shift(-1)}>
                Earlier
              </Button>
              <Button disabled={!sel.size} onClick={() => shift(1)}>
                Later
              </Button>
              <Button disabled={!sel.size} onClick={copy}>
                Copy
              </Button>
              <Button disabled={!sel.size} variant="danger" onClick={remove}>
                Delete
              </Button>
              <Button onClick={blank}>Blank page</Button>
              <Button onClick={() => setSel(sel.size === tiles.length ? new Set() : new Set(tiles.map((t) => t.key)))}>
                {sel.size === tiles.length ? "Select none" : "Select all"}
              </Button>
            </div>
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
        <div
          ref={grid}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={() => setDrag(null)}
          style={{
            display: "grid",
            gridTemplateColumns: `repeat(auto-fill, minmax(${thumb + 16}px, 1fr))`,
            gap: 12,
            marginTop: 12,
          }}
        >
          {shown.map((t, i) => {
            const d = docs[t.src];
            const size = d?.map.pages[t.page - 1] ?? docs[0]?.map.pages[0] ?? { w: 595, h: 842 };
            return (
              <div
                key={t.key}
                data-tile={i}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: 4,
                  padding: 6,
                  borderRadius: 10,
                  outline: chosen(t) ? "3px solid var(--accent, #6a5acd)" : "1px solid transparent",
                  opacity: drag && drag.over === i ? 0.6 : 1,
                }}
              >
                <button
                  type="button"
                  aria-pressed={chosen(t)}
                  aria-label={`Page ${i + 1}${t.page ? "" : ", blank"}${t.turn ? `, turned ${t.turn}°` : ""}`}
                  onClick={() => {
                    const next = new Set(sel);
                    if (next.has(t.key)) next.delete(t.key);
                    else next.add(t.key);
                    setSel(next);
                  }}
                  style={{ border: 0, padding: 0, background: "none", cursor: "pointer" }}
                >
                  {t.page && d ? (
                    <Page file={d.file} page={t.page} size={size} width={thumb} turn={t.turn} />
                  ) : (
                    <div
                      style={{
                        width: thumb,
                        height: (thumb * size.h) / size.w,
                        background: "#fff",
                        boxShadow: "0 1px 3px rgba(0,0,0,.25)",
                        display: "grid",
                        placeItems: "center",
                        color: "#888",
                      }}
                    >
                      Blank
                    </div>
                  )}
                </button>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <button
                    type="button"
                    aria-label={`Drag page ${i + 1}`}
                    onPointerDown={(e) => down(e, i)}
                    style={{
                      touchAction: "none",
                      cursor: "grab",
                      border: 0,
                      background: "none",
                      fontSize: 18,
                      padding: 4,
                    }}
                  >
                    ⠿
                  </button>
                  <span className="what num">
                    {i + 1}
                    {multi && docs.length > 1 && t.page ? ` · ${String.fromCharCode(65 + (t.src % 26))}${t.page}` : ""}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </main>
      <ActionBar>
        <Button variant={tiles.length ? "secondary" : "primary"} grow={!tiles.length} onClick={() => void add(true)}>
          {tiles.length ? "Start over" : multi ? "Open PDFs" : "Open a PDF"}
        </Button>
        {multi && tiles.length > 0 && <Button onClick={() => void add(false)}>Add PDF</Button>}
        {multi && sel.size > 0 && (
          <Button disabled={busy} onClick={() => void save(true)}>
            Save selected
          </Button>
        )}
        {tiles.length > 0 && (
          <Button variant="primary" grow disabled={busy} onClick={() => void save(false)}>
            {busy ? "Saving…" : "Save PDF"}
          </Button>
        )}
      </ActionBar>
    </>
  );
}
