// Whiteboard / Sketchpad: draw with a pen or marker, add lines, arrows, boxes, circles and text, erase by touching,
// and pan and zoom with two fingers. Every stroke is one undo step; the board saves as you go.
import { useMemo, useState } from "react";
import { ActionBar } from "../../shell/frame";
import type { AnyDef } from "../../templates/common";
import { confirmBox } from "../../ui/feedback";
import { BottomSheet, Button } from "../../ui/kit";
import { DocBar, DocStudio, type EditorProps } from "../kit/DocStudio";
import { fileName } from "../kit/export";
import { PanZoom, type DrawEvent } from "../kit/PanZoom";
import type { DocSpec } from "../kit/useDoc";
import * as B from "./board";
import { SaveImage } from "./SaveImage";
import { INK } from "./svg";

const SPEC: DocSpec<B.BoardDoc> = {
  tool: "whiteboard-sketchpad",
  schema: 1,
  blank: () => ({ title: "", bg: "grid", items: [] }),
  title: (d) => d.title,
};

const TOOLS: [B.Tool, string][] = [
  ["pen", "Pen"],
  ["marker", "Marker"],
  ["line", "Line"],
  ["arrow", "Arrow"],
  ["rect", "Box"],
  ["ellipse", "Circle"],
  ["text", "Text"],
  ["eraser", "Eraser"],
  ["hand", "Move"],
];
const COLORS = [INK, "#c2410c", "#2f6f3e", "#2c5c8f", "#7a3fa0", "#d4a017"];
const SIZES: [number, string][] = [
  [2, "Thin"],
  [4, "Medium"],
  [8, "Thick"],
];

function Editor({ api, close }: EditorProps<B.BoardDoc>) {
  const d = api.doc;
  const [tool, setTool] = useState<B.Tool>("pen");
  const [color, setColor] = useState(INK);
  const [size, setSize] = useState(4);
  const [live, setLive] = useState<B.Ink | null>(null);
  const [text, setText] = useState<{ x: number; y: number; value: string } | null>(null);
  // Marks touched by the eraser so far in this stroke: hidden now, removed (as one undo step) when it lifts.
  const [erased, setErased] = useState<ReadonlySet<B.Ink>>(new Set());
  const inner = useMemo(() => B.boardInner(d.items.filter((it) => !erased.has(it))), [d.items, erased]);
  const box = useMemo(() => B.bounds(d.items), [d.items]);
  const full = d.items.length >= B.MAX_ITEMS;

  const onDraw = (e: DrawEvent) => {
    const { x, y } = e.p;
    if (tool === "eraser") {
      if (e.phase === "start" || e.phase === "move") {
        const base = e.phase === "start" ? new Set<B.Ink>() : erased;
        const hit = d.items.filter((it) => !base.has(it) && B.hits(it, x, y, 8));
        if (hit.length || e.phase === "start") setErased(new Set([...base, ...hit]));
      } else {
        if (e.phase === "end" && erased.size) api.set({ ...d, items: d.items.filter((it) => !erased.has(it)) });
        setErased(new Set());
      }
      return;
    }
    if (tool === "text") {
      if (e.phase === "end") setText({ x, y, value: "" });
      return;
    }
    if (e.phase === "start") {
      if (full) return;
      if (tool === "pen" || tool === "marker")
        setLive({
          t: "pen",
          c: color,
          w: tool === "marker" ? size * 4 : size,
          hl: tool === "marker" || undefined,
          p: [x, y].map((n) => Math.round(n * 10) / 10),
        });
      else setLive({ t: tool as "line", c: color, w: size, x1: x, y1: y, x2: x, y2: y });
    } else if (e.phase === "move") {
      setLive((l) =>
        !l ? l : l.t === "pen" ? { ...l, p: B.addPoint(l.p, x, y) } : l.t === "text" ? l : { ...l, x2: x, y2: y },
      );
    } else if (e.phase === "end") {
      if (live) api.set({ ...d, items: [...d.items, live] });
      setLive(null);
    } else setLive(null);
  };

  const bg =
    d.bg === "plain" ? null : (
      <>
        <defs>
          <pattern id="wb-bg" width="24" height="24" patternUnits="userSpaceOnUse">
            {d.bg === "grid" ? (
              <path d="M24 0H0V24" fill="none" stroke="var(--color-line)" strokeWidth="1" />
            ) : (
              <circle cx="12" cy="12" r="1.2" fill="var(--color-line2)" />
            )}
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#wb-bg)" />
      </>
    );

  return (
    <>
      <main className="main screen" style={{ paddingBottom: 160 }}>
        <DocBar api={api} close={close} />
        <input
          className="field"
          aria-label="Board name"
          placeholder="Board name"
          value={d.title}
          onChange={(e) => api.set({ ...d, title: e.target.value }, "title")}
          style={{ fontWeight: 600, marginBottom: 8 }}
        />
        <div className="chips" role="toolbar" aria-label="Tools" style={{ marginBottom: 8 }}>
          {TOOLS.map(([t, l]) => (
            <button
              key={t}
              type="button"
              className="chip"
              aria-pressed={tool === t}
              onClick={() => setTool(t)}
              style={tool === t ? { background: "var(--color-hl)", fontWeight: 600 } : undefined}
            >
              {l}
            </button>
          ))}
        </div>
        <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", marginBottom: 8 }}>
          {COLORS.map((c, i) => (
            <button
              key={c}
              type="button"
              aria-label={`Colour ${i + 1}`}
              aria-pressed={color === c}
              onClick={() => setColor(c)}
              style={{
                width: 32,
                height: 32,
                borderRadius: 16,
                background: c,
                border: color === c ? "3px solid var(--color-accent)" : "1px solid var(--color-line)",
              }}
            />
          ))}
          <span style={{ width: 8 }} />
          {SIZES.map(([s, l]) => (
            <button
              key={s}
              type="button"
              className="chip"
              aria-pressed={size === s}
              onClick={() => setSize(s)}
              style={size === s ? { background: "var(--color-hl)" } : undefined}
            >
              {l}
            </button>
          ))}
        </div>
        <PanZoom label="Whiteboard" box={box} draw={tool !== "hand"} onDraw={onDraw} height="58vh" background={bg}>
          <g dangerouslySetInnerHTML={{ __html: inner }} />
          {live && <g dangerouslySetInnerHTML={{ __html: B.boardInner([live]) }} />}
        </PanZoom>
        {full && (
          <p className="err-inline" role="alert">
            This board is full ({B.MAX_ITEMS.toLocaleString()} marks). Start a new board, or erase some.
          </p>
        )}
        <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
          {(["plain", "grid", "dots"] as const).map((g) => (
            <button
              key={g}
              type="button"
              className="chip"
              aria-pressed={d.bg === g}
              onClick={() => api.set({ ...d, bg: g })}
              style={d.bg === g ? { background: "var(--color-hl)" } : undefined}
            >
              {g === "plain" ? "Plain" : g === "grid" ? "Grid" : "Dots"}
            </button>
          ))}
          <Button
            disabled={!d.items.length}
            onClick={async () => {
              if (await confirmBox("Clear the board?", "Undo brings it back.", "Clear")) api.set({ ...d, items: [] });
            }}
          >
            Clear
          </Button>
        </div>
      </main>
      <BottomSheet open={!!text} onClose={() => setText(null)} title="Add text">
        {text && (
          <div style={{ display: "grid", gap: 12 }}>
            <textarea
              className="field"
              aria-label="Text"
              autoFocus
              rows={3}
              value={text.value}
              onChange={(e) => setText({ ...text, value: e.target.value })}
            />
            <Button
              variant="primary"
              disabled={!text.value.trim()}
              onClick={() => {
                api.set({
                  ...d,
                  items: [
                    ...d.items,
                    {
                      t: "text",
                      c: color,
                      s: 12 + size * 3,
                      x: Math.round(text.x),
                      y: Math.round(text.y),
                      text: text.value,
                    },
                  ],
                });
                setText(null);
              }}
            >
              Add
            </Button>
          </div>
        )}
      </BottomSheet>
      <ActionBar>
        <SaveImage svg={() => B.boardSvg(d)} name={fileName(d.title, "whiteboard")} disabled={!d.items.length} />
      </ActionBar>
    </>
  );
}

export default function Whiteboard({ def }: { def: AnyDef }) {
  return <DocStudio def={def} spec={SPEC} Editor={Editor} noun="board" />;
}
