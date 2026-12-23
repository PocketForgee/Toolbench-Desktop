// Screenshot Annotator: arrows, boxes, numbered steps, text, highlight and hide (pixelate) on a picture. Everything
// is drawn on a canvas at the picture's full size, so the saved PNG is exactly what is on screen.
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { readAll } from "../core/bytes";
import { byteFile, pickFiles, saveFiles, savedIn } from "../core/files";
import { ActionBar } from "../shell/frame";
import { useOpener } from "../shell/opener";
import { useUnsaved } from "../shell/unsaved";
import { About, errorText, type AnyDef } from "../templates/common";
import { Button, Card, Chips, Segmented } from "../ui/kit";
import { stamp, writeOut } from "./camera";

type Tool = "arrow" | "box" | "step" | "text" | "hide" | "mark";
type Mark = { tool: Tool; x1: number; y1: number; x2: number; y2: number; color: string; n?: number; text?: string };

const COLORS: [string, string][] = [
  ["#e5322d", "Red"],
  ["#f28c18", "Orange"],
  ["#2563eb", "Blue"],
  ["#16a34a", "Green"],
  ["#111111", "Black"],
  ["#ffffff", "White"],
];

export function drawMarks(g: CanvasRenderingContext2D, img: CanvasImageSource, w: number, h: number, marks: Mark[]) {
  g.clearRect(0, 0, w, h);
  g.drawImage(img, 0, 0, w, h);
  const line = Math.max(3, Math.min(w, h) / 180);
  for (const m of marks) {
    const [x, y, X, Y] = [Math.min(m.x1, m.x2), Math.min(m.y1, m.y2), Math.max(m.x1, m.x2), Math.max(m.y1, m.y2)];
    g.save();
    g.strokeStyle = g.fillStyle = m.color;
    g.lineWidth = line;
    g.lineCap = g.lineJoin = "round";
    if (m.tool === "hide") {
      // Pixelate: shrink the box to a few blocks, then draw it back with hard edges.
      const bw = Math.max(1, X - x);
      const bh = Math.max(1, Y - y);
      const block = Math.max(8, Math.min(w, h) / 60);
      const t = document.createElement("canvas");
      t.width = Math.max(1, Math.round(bw / block));
      t.height = Math.max(1, Math.round(bh / block));
      t.getContext("2d")!.drawImage(img, x, y, bw, bh, 0, 0, t.width, t.height);
      g.imageSmoothingEnabled = false;
      g.drawImage(t, x, y, bw, bh);
    } else if (m.tool === "mark") {
      g.globalAlpha = 0.35;
      g.fillRect(x, y, X - x, Y - y);
    } else if (m.tool === "box") {
      g.strokeRect(x, y, X - x, Y - y);
    } else if (m.tool === "arrow") {
      const a = Math.atan2(m.y2 - m.y1, m.x2 - m.x1);
      const head = line * 5;
      g.beginPath();
      g.moveTo(m.x1, m.y1);
      g.lineTo(m.x2 - Math.cos(a) * head * 0.6, m.y2 - Math.sin(a) * head * 0.6);
      g.stroke();
      g.beginPath();
      g.moveTo(m.x2, m.y2);
      g.lineTo(m.x2 - head * Math.cos(a - 0.45), m.y2 - head * Math.sin(a - 0.45));
      g.lineTo(m.x2 - head * Math.cos(a + 0.45), m.y2 - head * Math.sin(a + 0.45));
      g.closePath();
      g.fill();
    } else if (m.tool === "step") {
      const r = line * 5;
      g.beginPath();
      g.arc(m.x1, m.y1, r, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = m.color === "#ffffff" ? "#111111" : "#ffffff";
      g.font = `700 ${r * 1.15}px Inter, Roboto, sans-serif`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(String(m.n ?? 1), m.x1, m.y1 + r * 0.06);
    } else if (m.tool === "text" && m.text) {
      g.font = `700 ${line * 7}px Inter, Roboto, sans-serif`;
      g.textBaseline = "top";
      g.lineWidth = line * 1.2;
      g.strokeStyle = m.color === "#ffffff" || m.color === "#f28c18" ? "#111111" : "#ffffff";
      g.strokeText(m.text, m.x1, m.y1);
      g.fillText(m.text, m.x1, m.y1);
    }
    g.restore();
  }
}

export default function Annotator({ def }: { def: AnyDef }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [img, setImg] = useState<{ bmp: ImageBitmap; name: string } | null>(null);
  const [marks, setMarks] = useState<Mark[]>([]);
  const [draft, setDraft] = useState<Mark | null>(null);
  const [tool, setTool] = useState<Tool>("arrow");
  const [color, setColor] = useState("#e5322d");
  const [text, setText] = useState("Tap here");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    const c = canvas.current;
    if (!c || !img) return;
    c.width = img.bmp.width;
    c.height = img.bmp.height;
    drawMarks(c.getContext("2d")!, img.bmp, c.width, c.height, draft ? [...marks, draft] : marks);
  }, [img, marks, draft]);

  const { kept, free } = useUnsaved(marks, marks.length > 0);
  const open = async () => {
    setErr(null);
    const [f] = await pickFiles(["image/*"], false);
    if (!f || !(await free())) return;
    try {
      const bytes = await readAll(byteFile(f), 60 << 20, "picture");
      const bmp = await createImageBitmap(new Blob([bytes as BlobPart])).catch(() => {
        throw new Error("That file isn't a picture this device can open.");
      });
      if (bmp.width * bmp.height > 40e6)
        throw new Error("This picture is too large to draw on. Shrink it below 40 megapixels first.");
      img?.bmp.close();
      setImg({ bmp, name: f.name.replace(/\.[^.]+$/, "") });
      setMarks([]);
    } catch (e) {
      setErr(errorText(e));
    }
  };
  useOpener(open);
  const at = (e: PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return [
      ((e.clientX - r.left) / r.width) * e.currentTarget.width,
      ((e.clientY - r.top) / r.height) * e.currentTarget.height,
    ] as const;
  };
  const down = (e: PointerEvent<HTMLCanvasElement>) => {
    const [x, y] = at(e);
    if (tool === "step") {
      setMarks((m) => [
        ...m,
        { tool, x1: x, y1: y, x2: x, y2: y, color, n: m.filter((k) => k.tool === "step").length + 1 },
      ]);
      return;
    }
    if (tool === "text") {
      if (text.trim()) setMarks((m) => [...m, { tool, x1: x, y1: y, x2: x, y2: y, color, text: text.trim() }]);
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    setDraft({ tool, x1: x, y1: y, x2: x, y2: y, color });
  };
  const move = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!draft) return;
    const [x, y] = at(e);
    setDraft({ ...draft, x2: x, y2: y });
  };
  const up = () => {
    if (draft && Math.hypot(draft.x2 - draft.x1, draft.y2 - draft.y1) > 6) setMarks((m) => [...m, draft]);
    setDraft(null);
  };
  const save = async () => {
    if (!canvas.current || !img) return;
    setBusy(true);
    setErr(null);
    try {
      const [out] = await writeOut([
        { name: `${img.name}-annotated-${stamp()}.png`, url: canvas.current.toDataURL("image/png") },
      ]);
      const n = out ? await saveFiles([out]) : 0;
      if (n) kept();
      setMsg(n ? `Saved to ${savedIn()}.` : null);
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <main className="main screen">
        <About def={def} hide={!!img} />
        {img && (
          <Card>
            <Segmented<Tool>
              label="Draw"
              value={tool}
              choices={[
                ["arrow", "Arrow"],
                ["box", "Box"],
                ["step", "1 2 3"],
                ["text", "Text"],
                ["mark", "Highlight"],
                ["hide", "Hide"],
              ]}
              onChange={setTool}
            />
            {tool !== "hide" && <Chips<string> value={color} choices={COLORS} onChange={setColor} />}
            {tool === "text" && (
              <label className="field">
                <span>Text, then tap where it goes</span>
                <input className="input" value={text} onChange={(e) => setText(e.target.value)} maxLength={120} />
              </label>
            )}
            <canvas
              ref={canvas}
              role="img"
              aria-label={`${img.name} with ${marks.length} ${marks.length === 1 ? "note" : "notes"}`}
              onPointerDown={down}
              onPointerMove={move}
              onPointerUp={up}
              onPointerCancel={() => setDraft(null)}
              style={{
                width: "100%",
                height: "auto",
                borderRadius: 8,
                touchAction: "none",
                cursor: "crosshair",
                background: "#eee",
              }}
            />
            <p className="what">
              {tool === "step"
                ? "Tap to place the next number."
                : tool === "text"
                  ? "Tap to place the text."
                  : "Drag on the picture."}
            </p>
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
      </main>
      <ActionBar>
        <Button onClick={() => void open()}>{img ? "Other picture" : "Pick a screenshot"}</Button>
        {img && (
          <>
            <Button disabled={!marks.length} onClick={() => setMarks((m) => m.slice(0, -1))}>
              Undo
            </Button>
            <Button variant="primary" grow disabled={busy} onClick={() => void save()}>
              Save PNG
            </Button>
          </>
        )}
      </ActionBar>
    </>
  );
}
