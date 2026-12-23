// PDF Presentation Mode: one page at a time on a black screen, full screen. Arrows, Space, Page Up/Down or a
// clicker step through; tap the right or left of the screen, or swipe, on a phone. B blanks the screen.
import { useCallback, useEffect, useRef, useState } from "react";
import { useNoAd } from "../../core/store";
import { ActionBar } from "../../shell/frame";
import { useOpener } from "../../shell/opener";
import { About, errorText, type AnyDef } from "../../templates/common";
import { Button, Card } from "../../ui/kit";
import { dpiFor, openPdf, pageUrl, type Opened } from "./core";
import Page from "./Page";

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

export default function Present({ def }: { def: AnyDef }) {
  const [doc, setDoc] = useState<Opened | null>(null);
  const [from, setFrom] = useState(1);
  const [on, setOn] = useState(false);
  useNoAd(on);
  const [i, setI] = useState(1);
  const [blank, setBlank] = useState(false);
  const [secs, setSecs] = useState(0);
  const [view, setView] = useState({ w: window.innerWidth, h: window.innerHeight });
  const [err, setErr] = useState<string | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const swipe = useRef<number | null>(null);
  const n = doc?.map.pages.length ?? 0;

  const open = async () => {
    setErr(null);
    try {
      const [d] = await openPdf();
      if (d) {
        setDoc(d);
        setFrom(1);
      }
    } catch (e) {
      setErr(errorText(e));
    }
  };
  useOpener(open);
  const start = () => {
    setI(Math.min(Math.max(1, from), n));
    setSecs(0);
    setBlank(false);
    setOn(true);
  };
  const stop = useCallback(() => {
    setOn(false);
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
  }, []);
  const go = useCallback((d: number) => setI((k) => Math.min(n, Math.max(1, k + d))), [n]);

  useEffect(() => {
    if (!on) return;
    void stage.current?.requestFullscreen?.().catch(() => {});
    stage.current?.focus();
    const t = setInterval(() => setSecs((s) => s + 1), 1000);
    const resize = () => setView({ w: window.innerWidth, h: window.innerHeight });
    const left = () => !document.fullscreenElement && setOn(false);
    window.addEventListener("resize", resize);
    document.addEventListener("fullscreenchange", left);
    return () => {
      clearInterval(t);
      window.removeEventListener("resize", resize);
      document.removeEventListener("fullscreenchange", left);
    };
  }, [on]);

  // The next two pages are drawn ahead, so stepping is instant.
  const size = doc?.map.pages[i - 1];
  const fit = size ? Math.min(view.w, (view.h * size.w) / size.h) : 0;
  useEffect(() => {
    if (!on || !doc) return;
    const px = Math.round(fit * Math.min(2, window.devicePixelRatio || 1));
    for (const k of [i + 1, i + 2]) {
      const s = doc.map.pages[k - 1];
      if (s) void pageUrl(doc.file, k, dpiFor(s, Math.ceil(px / 64) * 64)).catch(() => {});
    }
  }, [on, doc, i, fit]);

  const keys: Record<string, () => void> = {
    ArrowRight: () => go(1),
    ArrowDown: () => go(1),
    PageDown: () => go(1),
    " ": () => go(1),
    Enter: () => go(1),
    ArrowLeft: () => go(-1),
    ArrowUp: () => go(-1),
    PageUp: () => go(-1),
    Backspace: () => go(-1),
    Home: () => setI(1),
    End: () => setI(n),
    b: () => setBlank((b) => !b),
    ".": () => setBlank((b) => !b),
    Escape: stop,
  };

  return (
    <>
      <main className="main screen">
        <About def={def} hide={!!doc} />
        {doc && !on && (
          <Card>
            <p className="what">
              {doc.file.name} · {n} {n === 1 ? "page" : "pages"}
            </p>
            <label className="field">
              <span>Start at page</span>
              <input
                className="input"
                type="number"
                min={1}
                max={n}
                value={from}
                onChange={(e) => setFrom(Number(e.target.value) || 1)}
              />
            </label>
            <p className="what">Next: → Space or tap the right side. Back: ← or the left side. B blanks the screen.</p>
          </Card>
        )}
        {err && (
          <p className="err-inline" role="alert">
            {err}
          </p>
        )}
      </main>
      {on && doc && size && (
        <div
          ref={stage}
          tabIndex={0}
          role="application"
          aria-label={`Slide ${i} of ${n}`}
          onKeyDown={(e) => {
            const f = keys[e.key];
            if (f) {
              e.preventDefault();
              f();
            }
          }}
          onPointerDown={(e) => (swipe.current = e.clientX)}
          onPointerUp={(e) => {
            const s = swipe.current;
            swipe.current = null;
            if (s == null) return;
            const dx = e.clientX - s;
            if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
            else go(e.clientX > window.innerWidth / 3 ? 1 : -1);
          }}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 100,
            background: "#000",
            display: "grid",
            placeItems: "center",
            outline: "none",
            touchAction: "none",
            userSelect: "none",
          }}
        >
          {!blank && <Page key={i} file={doc.file} page={i} size={size} width={fit} eager label={`Slide ${i}`} />}
          <div
            style={{
              position: "fixed",
              left: 12,
              bottom: 10,
              color: "#bbb",
              font: "500 13px/1 Inter, sans-serif",
              opacity: 0.7,
            }}
            aria-live="polite"
          >
            {i} / {n} · {clock(secs)}
          </div>
          <button
            type="button"
            onPointerUp={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={stop}
            aria-label="End the show"
            style={{
              position: "fixed",
              right: 10,
              top: 10,
              background: "rgba(255,255,255,.12)",
              color: "#ddd",
              border: 0,
              borderRadius: 8,
              padding: "8px 12px",
              font: "500 14px Inter, sans-serif",
            }}
          >
            End
          </button>
        </div>
      )}
      <ActionBar>
        <Button variant={doc ? "secondary" : "primary"} grow={!doc} onClick={() => void open()}>
          {doc ? "Other PDF" : "Open a PDF"}
        </Button>
        {doc && (
          <Button variant="primary" grow onClick={start}>
            Start the show
          </Button>
        )}
      </ActionBar>
    </>
  );
}
