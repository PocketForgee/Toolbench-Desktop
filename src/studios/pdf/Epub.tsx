// EPUB Reader: the engine reads the book into clean chapter HTML (an allow-list of tags, pictures inline, no
// scripts, styles or links); it is shown in a sandboxed frame with your text size, face and paper. The place
// you stopped is kept per book.
import { useEffect, useMemo, useRef, useState } from "react";
import { pickFiles } from "../../core/files";
import type { FileRef } from "../../core/types";
import { ActionBar } from "../../shell/frame";
import { About, errorText, type AnyDef } from "../../templates/common";
import { Icon } from "../../design/Icon";
import { HeadAction } from "../../shell/headslot";
import { useOpener } from "../../shell/opener";
import { Button, Select } from "../../ui/kit";
import { pdfJob } from "./core";

type Book = { title: string; chapters: { title: string; html: string }[] };
type Paper = "day" | "sepia" | "night";
const PAPER: Record<Paper, [bg: string, ink: string]> = {
  day: ["#ffffff", "#1d1d1f"],
  sepia: ["#f4ecd8", "#3b2f1e"],
  night: ["#121212", "#d6d6d6"],
};
const FACES = { serif: "Georgia, 'Noto Serif', serif", sans: "Inter, 'Noto Sans', sans-serif" };
const PLACE = "epub-place:";

/** The chapter as a page of its own: our styles only, nothing runs. */
export function chapterDoc(html: string, size: number, face: keyof typeof FACES, paper: Paper) {
  const [bg, ink] = PAPER[paper];
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>
html{background:${bg};color:${ink};font:${size}px/1.6 ${FACES[face]};-webkit-text-size-adjust:none}
body{max-width:38em;margin:0 auto;padding:16px 20px 48px;overflow-wrap:break-word}
h1,h2,h3{line-height:1.25}img{max-width:100%;height:auto;display:block;margin:1em auto}
${paper === "night" ? "img{filter:brightness(.85)}" : ""}
table{border-collapse:collapse;max-width:100%}td,th{border:1px solid ${ink}33;padding:4px 8px}
blockquote{margin-left:1em;padding-left:1em;border-left:3px solid ${ink}33}pre{white-space:pre-wrap}.alt{opacity:.6}
</style></head><body>${html}</body></html>`;
}

export default function Epub({ def }: { def: AnyDef }) {
  const [file, setFile] = useState<FileRef | null>(null);
  const [book, setBook] = useState<Book | null>(null);
  const [i, setI] = useState(0);
  const [size, setSize] = useState(18);
  const [face, setFace] = useState<keyof typeof FACES>("serif");
  const [paper, setPaper] = useState<Paper>("day");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const scroll = useRef(0);

  const open = async () => {
    setErr(null);
    const [f] = await pickFiles(["application/epub+zip", "application/octet-stream"], false);
    if (!f) return;
    setBusy(true);
    try {
      const r = await pdfJob([f], { op: "book" });
      const b = JSON.parse(r.text ?? "{}") as Book;
      const saved = JSON.parse(localStorage.getItem(PLACE + f.name) ?? "null") as [number, number] | null;
      setFile(f);
      setBook(b);
      setI(Math.min(saved?.[0] ?? 0, b.chapters.length - 1));
      scroll.current = saved?.[1] ?? 0;
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  useOpener(open);

  const go = (k: number) => {
    if (!book) return;
    scroll.current = 0;
    setI(Math.max(0, Math.min(book.chapters.length - 1, k)));
  };

  const ch = book?.chapters[i];
  const doc = useMemo(() => (ch ? chapterDoc(ch.html, size, face, paper) : ""), [ch, size, face, paper]);

  // Keep the place: the chapter and how far down it, saved as you read.
  useEffect(() => {
    const f = frame.current;
    if (!f || !file) return;
    const onLoad = () => {
      const w = f.contentWindow;
      if (!w) return;
      const h = w.document.documentElement;
      w.scrollTo(0, scroll.current * (h.scrollHeight - h.clientHeight));
      w.addEventListener(
        "scroll",
        () => {
          const p = h.scrollTop / Math.max(1, h.scrollHeight - h.clientHeight);
          scroll.current = p;
          localStorage.setItem(PLACE + file.name, JSON.stringify([i, p]));
        },
        { passive: true },
      );
    };
    f.addEventListener("load", onLoad);
    localStorage.setItem(PLACE + file.name, JSON.stringify([i, scroll.current]));
    return () => f.removeEventListener("load", onLoad);
  }, [doc, file, i]);

  return (
    <>
      <main className="main screen">
        <About def={def} hide={!!book} />
        {book && ch && (
          <>
            <HeadAction>
              <button type="button" className="hbtn" disabled={busy} onClick={() => void open()}>
                <Icon name="folder" size={18} />
                Open
              </button>
            </HeadAction>
            <div className="tbar sticky" role="toolbar" aria-label="Reading">
              <Select
                className="tb tb-sel"
                label="Chapter"
                value={i}
                options={book.chapters.map((c, k): [number, string] => [k, c.title || `Chapter ${k + 1}`])}
                onChange={go}
                short={`Ch. ${i + 1} / ${book.chapters.length}`}
              />
              <span className="tb-group">
                <button
                  type="button"
                  className="tb"
                  onClick={() => setSize((s) => Math.max(12, s - 2))}
                  aria-label="Smaller text"
                >
                  A−
                </button>
                <button
                  type="button"
                  className="tb"
                  onClick={() => setSize((s) => Math.min(32, s + 2))}
                  aria-label="Larger text"
                >
                  A+
                </button>
              </span>
              <span className="tb-group" role="radiogroup" aria-label="Typeface">
                {(
                  [
                    ["serif", "Serif"],
                    ["sans", "Sans"],
                  ] as const
                ).map(([k, l]) => (
                  <button key={k} type="button" className="tb" aria-pressed={face === k} onClick={() => setFace(k)}>
                    {l}
                  </button>
                ))}
              </span>
              <span className="tb-group" role="radiogroup" aria-label="Paper">
                {(
                  [
                    ["day", "Day"],
                    ["sepia", "Sepia"],
                    ["night", "Night"],
                  ] as const
                ).map(([k, l]) => (
                  <button key={k} type="button" className="tb" aria-pressed={paper === k} onClick={() => setPaper(k)}>
                    {l}
                  </button>
                ))}
              </span>
            </div>
            <p className="what" style={{ margin: "0 4px" }}>
              {book.title || file?.name}
            </p>
          </>
        )}
        {err && (
          <p className="err-inline" role="alert">
            {err}
          </p>
        )}
        {ch && (
          <iframe
            ref={frame}
            title={ch.title || `Chapter ${i + 1}`}
            sandbox="allow-same-origin"
            srcDoc={doc}
            style={{
              width: "100%",
              height: "calc(var(--vh, 100vh) - var(--abh) - var(--sat) - var(--actbar-h, 96px) - 120px)",
              minHeight: 320,
              border: 0,
              borderRadius: 12,
              background: PAPER[paper][0],
              marginTop: 12,
            }}
          />
        )}
      </main>
      <ActionBar>
        {book && (
          <Button disabled={i <= 0} onClick={() => go(i - 1)}>
            Previous
          </Button>
        )}
        {!book && (
          <Button variant="primary" grow disabled={busy} onClick={() => void open()}>
            {busy ? "Opening…" : "Open an EPUB"}
          </Button>
        )}
        {book && (
          <Button variant="primary" grow disabled={i >= book.chapters.length - 1} onClick={() => go(i + 1)}>
            Next chapter
          </Button>
        )}
      </ActionBar>
    </>
  );
}
