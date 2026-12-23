// PDF Editor, PDF Annotator and Sign PDF: one page at a time with a drawing layer in page points. The editor
// writes into the page (text, white-out, shapes, pictures); the annotator adds real PDF comments that other
// apps can list, change or remove; Sign places a drawn or typed signature, the date and text.
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { pickFiles } from "../../core/files";
import { readAll } from "../../core/bytes";
import { byteFile } from "../../core/files";
import { ActionBar } from "../../shell/frame";
import { useOpener } from "../../shell/opener";
import { useUnsaved } from "../../shell/unsaved";
import { About, errorText, type AnyDef } from "../../templates/common";
import { BottomSheet, Button, Card, Chips, Segmented } from "../../ui/kit";
import { imageData, openPdf, pdfJob, pointIn, NOT_SAVED, saveResult, type Opened } from "./core";
import Page, { useWidth } from "./Page";

type Kind =
  | "text"
  | "rect"
  | "ellipse"
  | "line"
  | "arrow"
  | "ink"
  | "highlight"
  | "underline"
  | "strike"
  | "whiteout"
  | "image"
  | "note";
export type Item = {
  page: number;
  kind: Kind;
  x: number;
  y: number;
  w: number;
  h: number;
  points: [number, number][][];
  text: string;
  size: number;
  bold: boolean;
  color: string;
  fill: string;
  width: number;
  data: string;
  /** Picture's height over width, for placing. */
};
type Tool = Kind | "move" | "date";
type Mode = "edit" | "annotate" | "sign";

const MODES: Record<string, Mode> = { "pdf-editor": "edit", "pdf-annotator": "annotate", "sign-pdf": "sign" };
const TOOLS: Record<Mode, [Tool, string][]> = {
  edit: [
    ["text", "Text"],
    ["whiteout", "White-out"],
    ["rect", "Box"],
    ["ellipse", "Oval"],
    ["arrow", "Arrow"],
    ["line", "Line"],
    ["ink", "Pen"],
    ["image", "Picture"],
    ["move", "Move"],
  ],
  annotate: [
    ["highlight", "Highlight"],
    ["underline", "Underline"],
    ["strike", "Strike"],
    ["note", "Note"],
    ["text", "Text"],
    ["ink", "Pen"],
    ["rect", "Box"],
    ["arrow", "Arrow"],
    ["move", "Move"],
  ],
  sign: [
    ["image", "Signature"],
    ["date", "Date"],
    ["text", "Text"],
    ["ink", "Pen"],
    ["move", "Move"],
  ],
};
const COLORS: [string, string][] = [
  ["#1a1a1a", "Black"],
  ["#1f4fd1", "Blue"],
  ["#d22b2b", "Red"],
  ["#13803d", "Green"],
  ["#ffd400", "Yellow"],
];
const SIGN_FONTS = ["'Segoe Script', 'Brush Script MT', 'Dancing Script', cursive", "Caveat, cursive"];

const blank = (page: number, kind: Kind, color: string): Item => ({
  page,
  kind,
  x: 0,
  y: 0,
  w: 0,
  h: 0,
  points: [],
  text: "",
  size: 12,
  bold: false,
  color,
  fill: "",
  width: 2,
  data: "",
});

/** The item's box in page points, for picking and moving. */
export function boxOf(it: Item): [number, number, number, number] {
  if (it.points.length) {
    const ps = it.points.flat();
    const xs = ps.map((p) => p[0]);
    const ys = ps.map((p) => p[1]);
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
  }
  if (it.kind === "text") {
    const lines = it.text.split("\n");
    const w = it.w || Math.max(...lines.map((l) => l.length)) * it.size * 0.55;
    return [it.x, it.y, w, lines.length * it.size * 1.2];
  }
  if (it.kind === "note") return [it.x, it.y, 18, 18];
  return [it.x, it.y, it.w, it.h];
}

export function moved(it: Item, dx: number, dy: number): Item {
  return {
    ...it,
    x: it.x + dx,
    y: it.y + dy,
    points: it.points.map((s) => s.map(([x, y]) => [x + dx, y + dy] as [number, number])),
  };
}

const today = () => new Date().toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });

function Shape({ it, picked }: { it: Item; picked: boolean }) {
  const stroke = it.color || "#1a1a1a";
  const sw = it.width;
  const out = (() => {
    switch (it.kind) {
      case "text":
        return (
          <text
            x={it.x}
            y={it.y}
            fill={stroke}
            fontSize={it.size}
            fontWeight={it.bold ? 600 : 400}
            fontFamily="Inter, sans-serif"
          >
            {it.text.split("\n").map((l, i) => (
              <tspan key={i} x={it.x} y={it.y + it.size * 0.92 + i * it.size * 1.2}>
                {l || " "}
              </tspan>
            ))}
          </text>
        );
      case "rect":
        return (
          <rect
            x={it.x}
            y={it.y}
            width={it.w}
            height={it.h}
            fill={it.fill || "none"}
            stroke={stroke}
            strokeWidth={sw}
          />
        );
      case "whiteout":
        return (
          <rect
            x={it.x}
            y={it.y}
            width={it.w}
            height={it.h}
            fill="#fff"
            stroke="#bbb"
            strokeDasharray="3 2"
            strokeWidth={0.5}
          />
        );
      case "ellipse":
        return (
          <ellipse
            cx={it.x + it.w / 2}
            cy={it.y + it.h / 2}
            rx={it.w / 2}
            ry={it.h / 2}
            fill={it.fill || "none"}
            stroke={stroke}
            strokeWidth={sw}
          />
        );
      case "line":
      case "arrow": {
        const [a, b] = it.points[0] ?? [];
        if (!a || !b) return null;
        const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
        const k = 6 + sw * 2;
        const head = `${b[0]},${b[1]} ${b[0] - k * Math.cos(ang - 0.45)},${b[1] - k * Math.sin(ang - 0.45)} ${b[0] - k * Math.cos(ang + 0.45)},${b[1] - k * Math.sin(ang + 0.45)}`;
        return (
          <g stroke={stroke} fill={stroke} strokeWidth={sw} strokeLinecap="round">
            <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} />
            {it.kind === "arrow" && <polygon points={head} />}
          </g>
        );
      }
      case "ink":
        return (
          <g fill="none" stroke={stroke} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
            {it.points.map((s, i) => (
              <polyline key={i} points={s.map((p) => p.join(",")).join(" ")} />
            ))}
          </g>
        );
      case "highlight":
        return (
          <rect
            x={it.x}
            y={it.y}
            width={it.w}
            height={it.h}
            fill={stroke}
            fillOpacity={0.4}
            style={{ mixBlendMode: "multiply" }}
          />
        );
      case "underline":
        return (
          <line
            x1={it.x}
            x2={it.x + it.w}
            y1={it.y + it.h * 0.92}
            y2={it.y + it.h * 0.92}
            stroke={stroke}
            strokeWidth={Math.max(0.8, it.h * 0.07)}
          />
        );
      case "strike":
        return (
          <line
            x1={it.x}
            x2={it.x + it.w}
            y1={it.y + it.h * 0.55}
            y2={it.y + it.h * 0.55}
            stroke={stroke}
            strokeWidth={Math.max(0.8, it.h * 0.07)}
          />
        );
      case "note":
        return <rect x={it.x} y={it.y} width={18} height={18} fill="#ffd84d" stroke="#735a1a" strokeWidth={0.8} />;
      case "image":
        return <image href={it.data} x={it.x} y={it.y} width={it.w} height={it.h} preserveAspectRatio="none" />;
    }
  })();
  if (!picked) return out;
  const [x, y, w, h] = boxOf(it);
  return (
    <>
      {out}
      <rect
        x={x - 3}
        y={y - 3}
        width={w + 6}
        height={h + 6}
        fill="none"
        stroke="#1f6feb"
        strokeDasharray="4 3"
        strokeWidth={1}
      />
    </>
  );
}

/** A signature drawn with a finger or typed in a handwriting face, as a PNG with a clear background. */
function SignaturePad({
  open,
  onClose,
  onDone,
}: {
  open: boolean;
  onClose(): void;
  onDone(d: { url: string; w: number; h: number }): void;
}) {
  const cv = useRef<HTMLCanvasElement>(null);
  const [how, setHow] = useState<"draw" | "type">("draw");
  const [name, setName] = useState("");
  const [face, setFace] = useState(0);
  const [drew, setDrew] = useState(false);
  const inked = how === "type" ? name.trim() !== "" : drew;
  const last = useRef<[number, number] | null>(null);

  useEffect(() => {
    const c = cv.current;
    if (!c || !open) return;
    const g = c.getContext("2d")!;
    g.clearRect(0, 0, c.width, c.height);
    if (how === "type" && name.trim()) {
      g.fillStyle = "#0d1b4c";
      let px = 120;
      g.font = `${px}px ${SIGN_FONTS[face]}`;
      while (g.measureText(name).width > c.width - 40 && px > 20) g.font = `${(px -= 6)}px ${SIGN_FONTS[face]}`;
      g.textBaseline = "middle";
      g.fillText(name, 20, c.height / 2);
    }
  }, [how, name, face, open]);

  const at = (e: PointerEvent<HTMLCanvasElement>): [number, number] => {
    const b = e.currentTarget.getBoundingClientRect();
    return [
      ((e.clientX - b.left) / b.width) * e.currentTarget.width,
      ((e.clientY - b.top) / b.height) * e.currentTarget.height,
    ];
  };
  const draw = (e: PointerEvent<HTMLCanvasElement>) => {
    if (how !== "draw" || !last.current) return;
    const g = e.currentTarget.getContext("2d")!;
    const p = at(e);
    g.strokeStyle = "#0d1b4c";
    g.lineWidth = 5;
    g.lineCap = "round";
    g.lineJoin = "round";
    g.beginPath();
    g.moveTo(...last.current);
    g.lineTo(...p);
    g.stroke();
    last.current = p;
    setDrew(true);
  };
  const done = () => {
    const c = cv.current!;
    const g = c.getContext("2d")!;
    const px = g.getImageData(0, 0, c.width, c.height).data;
    let [x0, y0, x1, y1] = [c.width, c.height, 0, 0];
    for (let y = 0; y < c.height; y++)
      for (let x = 0; x < c.width; x++)
        if (px[(y * c.width + x) * 4 + 3]! > 8) {
          x0 = Math.min(x0, x);
          x1 = Math.max(x1, x);
          y0 = Math.min(y0, y);
          y1 = Math.max(y1, y);
        }
    if (x1 <= x0) return;
    const out = document.createElement("canvas");
    out.width = x1 - x0 + 12;
    out.height = y1 - y0 + 12;
    out.getContext("2d")!.drawImage(c, x0 - 6, y0 - 6, out.width, out.height, 0, 0, out.width, out.height);
    onDone({ url: out.toDataURL("image/png"), w: out.width, h: out.height });
  };

  return (
    <BottomSheet open={open} onClose={onClose} title="Your signature">
      <Segmented<"draw" | "type">
        label="How"
        value={how}
        choices={[
          ["draw", "Draw"],
          ["type", "Type"],
        ]}
        onChange={(v) => (setHow(v), setDrew(false))}
      />
      {how === "type" && (
        <>
          <input
            className="input"
            value={name}
            placeholder="Your name"
            aria-label="Your name"
            onChange={(e) => setName(e.target.value)}
          />
          <Chips<number>
            value={face}
            choices={[
              [0, "Script"],
              [1, "Hand"],
            ]}
            onChange={setFace}
          />
        </>
      )}
      <canvas
        ref={cv}
        width={900}
        height={300}
        aria-label={how === "draw" ? "Sign here with a finger or mouse" : "Signature preview"}
        onPointerDown={(e) => {
          if (how !== "draw") return;
          e.currentTarget.setPointerCapture(e.pointerId);
          last.current = at(e);
        }}
        onPointerMove={draw}
        onPointerUp={() => (last.current = null)}
        style={{
          width: "100%",
          aspectRatio: "3 / 1",
          background: "#fff",
          border: "1px dashed #999",
          borderRadius: 8,
          touchAction: "none",
        }}
      />
      <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
        <Button
          onClick={() => {
            const c = cv.current!;
            c.getContext("2d")!.clearRect(0, 0, c.width, c.height);
            setDrew(false);
            setName("");
          }}
        >
          Clear
        </Button>
        <Button variant="primary" grow disabled={!inked} onClick={done}>
          Use this signature
        </Button>
      </div>
    </BottomSheet>
  );
}

export default function Markup({ def }: { def: AnyDef }) {
  const mode = MODES[def.id] ?? "edit";
  const [doc, setDoc] = useState<Opened | null>(null);
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<Item[]>([]);
  // Undo and redo over every change to the marks, a move included.
  const [past, setPast] = useState<Item[][]>([]);
  const [future, setFuture] = useState<Item[][]>([]);
  const commit = (next: Item[]) => {
    setPast([...past, items]);
    setFuture([]);
    setItems(next);
  };
  const undo = () => {
    if (!past.length) return;
    setFuture([items, ...future]);
    setItems(past.at(-1)!);
    setPast(past.slice(0, -1));
    setPicked(null);
  };
  const redo = () => {
    if (!future.length) return;
    setPast([...past, items]);
    setItems(future[0]!);
    setFuture(future.slice(1));
    setPicked(null);
  };
  const [tool, setTool] = useState<Tool>(TOOLS[mode][0]![0]);
  const [color, setColor] = useState(mode === "annotate" ? "#ffd400" : mode === "sign" ? "#0d1b4c" : "#1a1a1a");
  const [size, setSize] = useState(12);
  const [text, setText] = useState("");
  const [picture, setPicture] = useState<{ url: string; w: number; h: number } | null>(null);
  const [pad, setPad] = useState(false);
  const [draft, setDraft] = useState<Item | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const start = useRef<[number, number] | null>(null);
  const host = useRef<HTMLDivElement>(null);
  const width = useWidth(host);
  const size0 = doc?.map.pages[page - 1];

  const { kept, free } = useUnsaved(items, items.length > 0);
  const open = async () => {
    setErr(null);
    setMsg(null);
    try {
      const [d] = await openPdf();
      if (!d || !(await free())) return;
      setDoc(d);
      setPage(1);
      setItems([]);
      setPast([]);
      setFuture([]);
      setPicked(null);
    } catch (e) {
      setErr(errorText(e));
    }
  };
  useOpener(open);

  const choosePicture = async () => {
    const [f] = await pickFiles(["image/*"], false);
    if (!f) return;
    try {
      const bytes = await readAll(byteFile(f), 40 << 20, "picture");
      setPicture(await imageData(new Blob([bytes as BlobPart], { type: f.mime })));
      setTool("image");
    } catch (e) {
      setErr(errorText(e));
    }
  };

  const pick = (p: [number, number]) => {
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i]!;
      if (it.page !== page) continue;
      const [x, y, w, h] = boxOf(it);
      if (p[0] >= x - 6 && p[0] <= x + w + 6 && p[1] >= y - 6 && p[1] <= y + h + 6) return i;
    }
    return null;
  };

  const down = (e: PointerEvent<SVGSVGElement>) => {
    if (!size0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = pointIn(e, e.currentTarget, size0);
    start.current = p;
    setErr(null);
    if (tool === "move") {
      const k = pick(p);
      setPicked(k);
      // One undo step for the whole drag.
      if (k != null) {
        setPast([...past, items]);
        setFuture([]);
      }
      return;
    }
    const it = blank(page, tool === "date" ? "text" : tool, color);
    it.size = size;
    if (tool === "text" || tool === "date" || tool === "note") {
      const words = tool === "date" ? today() : text.trim();
      if (!words) {
        setErr(
          tool === "note"
            ? "Type the note first, then tap where it goes."
            : "Type the text first, then tap where it goes.",
        );
        return;
      }
      Object.assign(it, { x: p[0], y: p[1], text: words });
      commit([...items, it]);
      setPicked(items.length);
      return;
    }
    if (tool === "image") {
      if (!picture) {
        if (mode === "sign") setPad(true);
        else void choosePicture();
        return;
      }
      const w = Math.min(size0.w * 0.4, mode === "sign" ? 150 : 220);
      const h = (w * picture.h) / picture.w;
      Object.assign(it, { x: p[0] - w / 2, y: p[1] - h / 2, w, h, data: picture.url });
      commit([...items, it]);
      setPicked(items.length);
      return;
    }
    if (tool === "ink") it.points = [[p]];
    if (tool === "line" || tool === "arrow") it.points = [[p, p]];
    if (tool === "highlight" || tool === "underline" || tool === "strike") it.color = color;
    if (tool === "whiteout") it.color = "#ffffff";
    Object.assign(it, { x: p[0], y: p[1] });
    setDraft(it);
  };

  const move = (e: PointerEvent<SVGSVGElement>) => {
    if (!size0 || !start.current) return;
    const p = pointIn(e, e.currentTarget, size0);
    if (tool === "move") {
      if (picked == null) return;
      const [dx, dy] = [p[0] - start.current[0], p[1] - start.current[1]];
      start.current = p;
      setItems(items.map((it, i) => (i === picked ? moved(it, dx, dy) : it)));
      return;
    }
    if (!draft) return;
    const [sx, sy] = start.current;
    if (draft.kind === "ink") setDraft({ ...draft, points: [[...draft.points[0]!, p]] });
    else if (draft.kind === "line" || draft.kind === "arrow") setDraft({ ...draft, points: [[[sx, sy], p]] });
    else
      setDraft({
        ...draft,
        x: Math.min(sx, p[0]),
        y: Math.min(sy, p[1]),
        w: Math.abs(p[0] - sx),
        h: Math.abs(p[1] - sy),
      });
  };

  const up = () => {
    start.current = null;
    if (!draft) return;
    const [, , w, h] = boxOf(draft);
    if (draft.kind === "ink" ? draft.points[0]!.length > 1 : Math.hypot(w, h) > 4) {
      commit([...items, draft]);
      setPicked(null);
    }
    setDraft(null);
  };

  const save = async () => {
    if (!doc || !items.length) return;
    setBusy(true);
    setErr(null);
    setMsg(null);
    try {
      const r = await pdfJob([doc.file], {
        op: "draw",
        annots: mode === "annotate",
        items,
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
  const onPage = items.filter((it) => it.page === page).length;
  const needsText = tool === "text" || tool === "note";
  return (
    <>
      <main className="main screen">
        <About def={def} hide={!!doc} />
        {doc && size0 && (
          <Card>
            <Chips<Tool> value={tool} choices={TOOLS[mode]} onChange={setTool} />
            {tool !== "move" && tool !== "whiteout" && tool !== "image" && (
              <Chips<string> value={color} choices={COLORS} onChange={setColor} />
            )}
            {needsText && (
              <label className="field">
                <span>{tool === "note" ? "Note, then tap where it goes" : "Text, then tap where it goes"}</span>
                <textarea
                  className="input"
                  rows={2}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  maxLength={2000}
                />
              </label>
            )}
            {(tool === "text" || tool === "date") && (
              <Chips<number>
                value={size}
                choices={[
                  [9, "Small"],
                  [12, "Normal"],
                  [16, "Large"],
                  [24, "Huge"],
                ]}
                onChange={setSize}
              />
            )}
            {tool === "image" && (
              <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                <Button onClick={() => (mode === "sign" ? setPad(true) : void choosePicture())}>
                  {picture
                    ? mode === "sign"
                      ? "New signature"
                      : "Other picture"
                    : mode === "sign"
                      ? "Make a signature"
                      : "Pick a picture"}
                </Button>
                {picture && <img src={picture.url} alt="Ready to place" style={{ height: 36, background: "#fff" }} />}
                {picture && <span className="what">Tap the page to place it, then Move to adjust.</span>}
              </div>
            )}
            {picked != null && items[picked] && (
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginTop: 8 }}>
                {items[picked]!.kind === "image" && (
                  <>
                    <Button
                      onClick={() =>
                        commit(items.map((it, i) => (i === picked ? { ...it, w: it.w / 1.15, h: it.h / 1.15 } : it)))
                      }
                    >
                      Smaller
                    </Button>
                    <Button
                      onClick={() =>
                        commit(items.map((it, i) => (i === picked ? { ...it, w: it.w * 1.15, h: it.h * 1.15 } : it)))
                      }
                    >
                      Bigger
                    </Button>
                  </>
                )}
                <Button
                  variant="danger"
                  onClick={() => {
                    commit(items.filter((_, i) => i !== picked));
                    setPicked(null);
                  }}
                >
                  Delete this
                </Button>
              </div>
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
        {doc && size0 && width > 0 && (
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
            <Page
              key={page}
              file={doc.file}
              page={page}
              size={size0}
              width={Math.min(width, 900)}
              eager
              label={`Page ${page} of ${n}, ${onPage} ${onPage === 1 ? "mark" : "marks"}`}
              svg={{
                onPointerDown: down,
                onPointerMove: move,
                onPointerUp: up,
                onPointerCancel: () => setDraft(null),
                style: { touchAction: "none", cursor: tool === "move" ? "move" : "crosshair" },
              }}
              overlay={
                <>
                  {items.map((it, i) => (it.page === page ? <Shape key={i} it={it} picked={i === picked} /> : null))}
                  {draft && <Shape it={draft} picked={false} />}
                </>
              }
            />
            {n > 1 && (
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <Button disabled={page <= 1} onClick={() => (setPage(page - 1), setPicked(null))}>
                  Previous page
                </Button>
                <span className="what num">
                  {page} / {n}
                </span>
                <Button disabled={page >= n} onClick={() => (setPage(page + 1), setPicked(null))}>
                  Next page
                </Button>
              </div>
            )}
            {n > 1 && (
              <div
                role="list"
                aria-label="Pages"
                style={{ display: "flex", gap: 8, overflowX: "auto", maxWidth: "100%", padding: "4px 2px 8px" }}
              >
                {doc.map.pages.map((sz, k) => (
                  <button
                    key={k}
                    type="button"
                    role="listitem"
                    aria-current={k + 1 === page ? "page" : undefined}
                    aria-label={`Page ${k + 1}`}
                    onClick={() => (setPage(k + 1), setPicked(null))}
                    style={{
                      border: 0,
                      padding: 2,
                      borderRadius: 4,
                      background: "none",
                      outline: k + 1 === page ? "3px solid var(--accent, #6a5acd)" : "none",
                      flex: "none",
                    }}
                  >
                    <Page file={doc.file} page={k + 1} size={sz} width={56} />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </main>
      {pad && (
        <SignaturePad
          open
          onClose={() => setPad(false)}
          onDone={(d) => {
            setPicture(d);
            setPad(false);
            setTool("image");
          }}
        />
      )}
      <ActionBar>
        <Button variant={doc ? "secondary" : "primary"} grow={!doc} onClick={() => void open()}>
          {doc ? "Other PDF" : "Open a PDF"}
        </Button>
        {doc && (
          <>
            <Button disabled={!past.length} onClick={undo}>
              Undo
            </Button>
            <Button disabled={!future.length} onClick={redo}>
              Redo
            </Button>
            <Button variant="primary" grow disabled={busy || !items.length} onClick={() => void save()}>
              {busy ? "Saving…" : "Save PDF"}
            </Button>
          </>
        )}
      </ActionBar>
    </>
  );
}
