// PDF Viewer: every page in one scroll, drawn as it comes into view; zoom, night mode, jump to a page or a
// bookmark, and find text with the hits marked on the page.
import { useEffect, useRef, useState } from "react";
import { ActionBar } from "../../shell/frame";
import { About, errorText, type AnyDef } from "../../templates/common";
import { Button, Card } from "../../ui/kit";
import { openPdf, pdfJob, type Opened, type Rect } from "./core";
import Page, { useWidth } from "./Page";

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
  const [hits, setHits] = useState<Hit[] | null>(null);
  const [at, setAt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [current, setCurrent] = useState(1);
  const host = useRef<HTMLDivElement>(null);
  const width = useWidth(host);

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
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [doc]);

  const pageW = Math.max(120, width * zoom);
  return (
    <>
      <main className="main screen" style={{ paddingBottom: 200 }}>
        <About def={def} />
        {doc && (
          <Card>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <input
                className="input"
                style={{ flex: "1 1 160px" }}
                value={query}
                placeholder={`Find in this ${noun}`}
                aria-label={`Find in this ${noun}`}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && void find()}
              />
              <Button disabled={busy || !query.trim()} onClick={() => void find()}>
                Find
              </Button>
              {hits && (
                <>
                  <Button disabled={!hits.length} onClick={() => step(-1)} aria-label="Previous match">
                    ‹
                  </Button>
                  <span className="what" role="status">
                    {hits.length ? `${at + 1} of ${hits.length}` : "Not found"}
                  </span>
                  <Button disabled={!hits.length} onClick={() => step(1)} aria-label="Next match">
                    ›
                  </Button>
                </>
              )}
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginTop: 8 }}>
              <Button onClick={() => setZoom((z) => Math.max(0.5, z / 1.25))} aria-label="Zoom out">
                −
              </Button>
              <Button onClick={() => setZoom(1)}>Fit</Button>
              <Button onClick={() => setZoom((z) => Math.min(4, z * 1.25))} aria-label="Zoom in">
                +
              </Button>
              <Button aria-pressed={dark} onClick={() => setDark(!dark)}>
                {dark ? "Day" : "Night"}
              </Button>
              <select
                className="input"
                style={{ width: "auto" }}
                aria-label="Go to page"
                value={current}
                onChange={(e) => go(Number(e.target.value))}
              >
                {doc.map.pages.map((_, i) => (
                  <option key={i} value={i + 1}>
                    Page {i + 1} of {doc.map.pages.length}
                  </option>
                ))}
              </select>
              {doc.map.outline.length > 0 && (
                <select
                  className="input"
                  style={{ width: "auto", maxWidth: 220 }}
                  aria-label="Go to bookmark"
                  value=""
                  onChange={(e) => e.target.value && go(Number(e.target.value))}
                >
                  <option value="">Bookmarks</option>
                  {doc.map.outline.map((o, i) => (
                    <option key={i} value={o.page}>
                      {" ".repeat((o.level - 1) * 2) + o.title}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </Card>
        )}
        {err && (
          <p className="err-inline" role="alert">
            {err}
          </p>
        )}
        <div ref={host} style={{ width: "100%" }} />
        {doc && (
          <div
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
      <ActionBar>
        <Button variant={doc ? "secondary" : "primary"} grow onClick={() => void open()}>
          {doc ? `Open another ${noun}` : `Open a ${noun}`}
        </Button>
      </ActionBar>
    </>
  );
}
