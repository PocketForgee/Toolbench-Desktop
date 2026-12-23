// PDF Viewer: every page in one scroll, drawn as it comes into view; zoom, night mode, jump to a page or a
// bookmark, and find text with the hits marked on the page.
import { useEffect, useRef, useState } from "react";
import { ActionBar } from "../../shell/frame";
import { About, errorText, type AnyDef } from "../../templates/common";
import { Icon } from "../../design/Icon";
import { HeadAction } from "../../shell/headslot";
import { useOpener } from "../../shell/opener";
import { Button, Select } from "../../ui/kit";
import { openPdf, pdfJob, type Opened, type Rect } from "./core";
import Page, { useWidth } from "./Page";
import { usePinch } from "../../ui/ZoomView";
import { pageScroller } from "../../core/page";

type Hit = { page: number; rect: Rect };

/** `pick` opens something else as a PDF (the Office viewers); `noun` names it on the buttons. */
export default function Viewer({
  def,
  pick = openPdf,
  noun = "PDF",
}: {
  def: AnyDef;
  pick?: () => Promise<Opened[]>;
  noun?: string;
}) {
  const [doc, setDoc] = useState<Opened | null>(null);
  const [zoom, setZoom] = useState(1);
  const [dark, setDark] = useState(false);
  const [query, setQuery] = useState("");
  const [finding, setFinding] = useState(false);
  const [hits, setHits] = useState<Hit[] | null>(null);
  const [at, setAt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [current, setCurrent] = useState(1);
  const host = useRef<HTMLDivElement>(null);
  const width = useWidth(host);
  const pages = useRef<HTMLDivElement>(null);
  usePinch(pages, zoom, setZoom, !!doc);

  const open = async () => {
    setErr(null);
    try {
      const [d] = await pick();
      if (!d) return;
      setDoc(d);
      setHits(null);
      setZoom(1);
      setCurrent(1);
    } catch (e) {
      setErr(errorText(e));
    }
  };
  useOpener(open);
  const go = (page: number) => document.getElementById(`pv-${page}`)?.scrollIntoView({ block: "start" });

  const find = async () => {
    if (!doc || !query.trim()) return;
    setBusy(true);
    setErr(null);
    try {
      const r = await pdfJob([doc.file], { op: "find", query });
      const h = (JSON.parse(r.text ?? "{}") as { hits: Hit[] }).hits;
      setHits(h);
      setAt(0);
      if (h[0]) go(h[0].page);
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const step = (d: number) => {
    if (!hits?.length) return;
    const k = (at + d + hits.length) % hits.length;
    setAt(k);
    go(hits[k]!.page);
  };

  // The page at the top of the view, for the page box.
  useEffect(() => {
    if (!doc) return;
    const onScroll = () => {
      const els = document.querySelectorAll<HTMLElement>("[data-pv]");
      for (const el of els) {
        if (el.getBoundingClientRect().bottom > 120) {
          setCurrent(Number(el.dataset.pv));
          break;
        }
      }
    };
    const box = pageScroller();
    box.addEventListener("scroll", onScroll, { passive: true });
    return () => box.removeEventListener("scroll", onScroll);
  }, [doc]);

  const pageW = Math.max(120, width * zoom);
  return (
    <>
      <main className="main screen">
        <About def={def} hide={!!doc} />
        {doc && (
          <>
            <HeadAction>
              <button type="button" className="hbtn" onClick={() => void open()}>
                <Icon name="folder" size={18} />
                Open
              </button>
            </HeadAction>
            {/* One slim bar: the pages keep most of the screen. */}
            <div className="tbar sticky" role="toolbar" aria-label={`${noun} tools`}>
              <button
                type="button"
                className="tb ico"
                aria-label={`Find in this ${noun}`}
                aria-pressed={finding}
                onClick={() => setFinding(!finding)}
              >
                <Icon name="search" size={18} />
              </button>
              <span className="tb-group">
                <button
                  type="button"
                  className="tb ico"
                  aria-label="Zoom out"
                  onClick={() => setZoom((z) => Math.max(0.5, z / 1.25))}
                >
                  <Icon name="minus" size={18} />
                </button>
                <button type="button" className="tb num" aria-label="Fit to width" onClick={() => setZoom(1)}>
                  {zoom === 1 ? "Fit" : `${Math.round(zoom * 100)}%`}
                </button>
                <button
                  type="button"
                  className="tb ico"
                  aria-label="Zoom in"
                  onClick={() => setZoom((z) => Math.min(5, z * 1.25))}
                >
                  <Icon name="plus" size={18} />
                </button>
              </span>
              <button
                type="button"
                className="tb ico"
                aria-label="Night reading"
                aria-pressed={dark}
                onClick={() => setDark(!dark)}
              >
                <Icon name="moon" size={18} />
              </button>
              <span className="tb-fill" />
              <Select
                className="tb tb-sel num"
                label="Go to page"
                value={current}
                options={doc.map.pages.map((_, i): [number, string] => [
                  i + 1,
                  `Page ${i + 1} of ${doc.map.pages.length}`,
                ])}
                onChange={go}
                short={`${current} / ${doc.map.pages.length}`}
              />
              {doc.map.outline.length > 0 && (
                <Select
                  className="tb tb-sel ico"
                  label="Go to bookmark"
                  placeholder="Bookmarks"
                  value={-1}
                  options={doc.map.outline.map((o): [number, string] => [
                    o.page,
                    "\u2003".repeat(o.level - 1) + o.title,
                  ])}
                  onChange={go}
                  short={<Icon name="book" size={18} />}
                />
              )}
            </div>
            {finding && (
              <div className="tbar">
                <input
                  className="tb-input"
                  value={query}
                  autoFocus
                  placeholder={`Find in this ${noun}`}
                  aria-label={`Find in this ${noun}`}
                  onChange={(e) => (setQuery(e.target.value), setHits(null))}
                  onKeyDown={(e) => e.key === "Enter" && void find()}
                />
                {hits ? (
                  <>
                    <span className="tb-note num" role="status">
                      {hits.length ? `${at + 1}/${hits.length}` : "None"}
                    </span>
                    <button
                      type="button"
                      className="tb ico"
                      disabled={!hits.length}
                      onClick={() => step(-1)}
                      aria-label="Previous match"
                    >
                      <Icon name="chevup" size={18} />
                    </button>
                    <button
                      type="button"
                      className="tb ico"
                      disabled={!hits.length}
                      onClick={() => step(1)}
                      aria-label="Next match"
                    >
                      <Icon name="chevdown" size={18} />
                    </button>
                  </>
                ) : (
                  <button type="button" className="tb" disabled={busy || !query.trim()} onClick={() => void find()}>
                    Find
                  </button>
                )}
              </div>
            )}
          </>
        )}
        {err && (
          <p className="err-inline" role="alert">
            {err}
          </p>
        )}
        <div ref={host} style={{ width: "100%" }} />
        {doc && (
          <div
            ref={pages}
            className="pdfpages"
            style={{
              overflowX: zoom > 1 ? "auto" : "visible",
              display: "flex",
              flexDirection: "column",
              alignItems: zoom > 1 ? "flex-start" : "center",
              gap: 12,
              background: dark ? "#000" : undefined,
              padding: dark ? 8 : 0,
            }}
          >
            {doc.map.pages.map((size, i) => (
              <div key={i} id={`pv-${i + 1}`} data-pv={i + 1} style={{ scrollMarginTop: 72 }}>
                <Page
                  file={doc.file}
                  page={i + 1}
                  size={size}
                  width={pageW}
                  dark={dark}
                  eager={i < 2}
                  label={`Page ${i + 1} of ${doc.map.pages.length}`}
                  overlay={hits
                    ?.map((h, k) => ({ h, k }))
                    .filter(({ h }) => h.page === i + 1)
                    .map(({ h, k }) => (
                      <rect
                        key={k}
                        x={h.rect[0]}
                        y={h.rect[1]}
                        width={h.rect[2]}
                        height={h.rect[3]}
                        fill={k === at ? "#ff8a00" : "#ffd400"}
                        fillOpacity={0.45}
                      />
                    ))}
                />
              </div>
            ))}
          </div>
        )}
      </main>
      {!doc && (
        <ActionBar>
          <Button variant="primary" grow onClick={() => void open()}>
            {`Open a ${noun}`}
          </Button>
        </ActionBar>
      )}
    </>
  );
}
