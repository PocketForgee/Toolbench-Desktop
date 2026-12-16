// Touchscreen Test: full screen. "Draw" traces every finger in its own colour and counts how many touch at once;
// "Grid" fills each cell you touch, so a dead strip of the screen shows as cells that never fill.
import { useEffect, useRef, useState } from "react";
import { useNoAd } from "../../core/store";
import { About, type AnyDef } from "../../templates/common";
import { Button, Segmented } from "../../ui/kit";

type Mode = "draw" | "grid";
const COLORS = [
  "#e11d48",
  "#2563eb",
  "#16a34a",
  "#d97706",
  "#7c3aed",
  "#0891b2",
  "#db2777",
  "#65a30d",
  "#ea580c",
  "#4f46e5",
];
const [GC, GR] = [8, 14];

export default function TouchTest({ def }: { def: AnyDef }) {
  const [mode, setMode] = useState<Mode>("draw");
  const [open, setOpen] = useState(false);
  useNoAd(open);
  const [most, setMost] = useState(0);
  const [filled, setFilled] = useState(0);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const c = canvas.current;
    if (!open || !c) return;
    const dpr = window.devicePixelRatio || 1;
    c.width = c.clientWidth * dpr;
    c.height = c.clientHeight * dpr;
    const g = c.getContext("2d")!;
    g.scale(dpr, dpr);
    const live = new Map<number, { x: number; y: number; color: string }>();
    const cells = new Set<number>();
    const [cw, ch] = [c.clientWidth / GC, c.clientHeight / GR];
    if (mode === "grid") {
      g.strokeStyle = "#cfcad6";
      for (let i = 0; i <= GC; i++) g.strokeRect(i * cw, 0, 0, c.clientHeight);
      for (let j = 0; j <= GR; j++) g.strokeRect(0, j * ch, c.clientWidth, 0);
    }
    const mark = (x: number, y: number) => {
      const k = Math.min(GR - 1, Math.floor(y / ch)) * GC + Math.min(GC - 1, Math.floor(x / cw));
      if (cells.has(k)) return;
      cells.add(k);
      g.fillStyle = "#86efac";
      g.fillRect((k % GC) * cw + 1, Math.floor(k / GC) * ch + 1, cw - 2, ch - 2);
      setFilled(cells.size);
    };
    const down = (e: PointerEvent) => {
      e.preventDefault();
      live.set(e.pointerId, { x: e.offsetX, y: e.offsetY, color: COLORS[live.size % COLORS.length]! });
      setMost((m) => Math.max(m, live.size));
      if (mode === "grid") mark(e.offsetX, e.offsetY);
    };
    const move = (e: PointerEvent) => {
      const p = live.get(e.pointerId);
      if (!p) return;
      for (const ev of e.getCoalescedEvents?.() ?? [e]) {
        if (mode === "grid") mark(ev.offsetX, ev.offsetY);
        else {
          g.strokeStyle = p.color;
          g.lineWidth = 4;
          g.lineCap = "round";
          g.beginPath();
          g.moveTo(p.x, p.y);
          g.lineTo(ev.offsetX, ev.offsetY);
          g.stroke();
        }
        p.x = ev.offsetX;
        p.y = ev.offsetY;
      }
    };
    const up = (e: PointerEvent) => live.delete(e.pointerId);
    c.addEventListener("pointerdown", down);
    c.addEventListener("pointermove", move);
    c.addEventListener("pointerup", up);
    c.addEventListener("pointercancel", up);
    return () => {
      c.removeEventListener("pointerdown", down);
      c.removeEventListener("pointermove", move);
      c.removeEventListener("pointerup", up);
      c.removeEventListener("pointercancel", up);
    };
  }, [open, mode]);

  if (open)
    return (
      <div
        role="dialog"
        aria-label="Touch test"
        style={{ position: "fixed", inset: 0, zIndex: 50, background: "#fff" }}
      >
        <canvas ref={canvas} style={{ width: "100%", height: "100%", touchAction: "none", display: "block" }} />
        <div
          style={{
            position: "absolute",
            top: 8,
            left: 8,
            right: 8,
            display: "flex",
            gap: 8,
            alignItems: "center",
            pointerEvents: "none",
          }}
        >
          <span className="chip num" style={{ pointerEvents: "auto" }}>
            {mode === "grid" ? `${filled} of ${GC * GR} cells` : `Most fingers at once: ${most}`}
          </span>
          <span style={{ flex: 1 }} />
          <span style={{ pointerEvents: "auto" }}>
            <Button onClick={() => setOpen(false)}>Done</Button>
          </span>
        </div>
      </div>
    );

  return (
    <main className="main screen">
      <About def={def} />
      <Segmented<Mode>
        label="Test"
        value={mode}
        choices={[
          ["draw", "Draw and multi-touch"],
          ["grid", "Fill the grid"],
        ]}
        onChange={setMode}
      />
      {most > 0 && (
        <p className="what num">
          Last test: up to {most} fingers at once{mode === "grid" ? `, ${filled} of ${GC * GR} cells` : ""}.
        </p>
      )}
      <Button
        variant="primary"
        onClick={() => {
          setMost(0);
          setFilled(0);
          setOpen(true);
        }}
      >
        Start
      </Button>
      <p className="what">
        Draw slowly from edge to edge. A line that breaks, or a cell that won't fill, marks a spot the screen doesn't
        feel.
      </p>
    </main>
  );
}
