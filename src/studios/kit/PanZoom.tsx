// An SVG canvas with pan (drag, or two fingers) and zoom (pinch, Ctrl/⌘ + wheel, or the buttons). Studios draw in
// world units inside it; `onDraw` gets one-finger or mouse strokes in world units when a drawing tool is on.
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "../../ui/kit";
import { fit, pinch, toWorld, zoomAt, type Pt, type View } from "./view";

export type DrawEvent = { phase: "start" | "move" | "end" | "cancel"; p: Pt; pressure: number };

export function PanZoom({
  children,
  box,
  draw,
  onDraw,
  height = "60vh",
  label,
  background,
}: {
  children: ReactNode;
  /** The drawing's bounds, for Fit. */
  box?: { x: number; y: number; w: number; h: number };
  /** One finger draws (true) or pans (false). Two fingers always pan and zoom. */
  draw?: boolean;
  onDraw?(e: DrawEvent): void;
  height?: number | string;
  label: string;
  background?: ReactNode;
}) {
  const ref = useRef<SVGSVGElement>(null);
  const [view, setView] = useState<View>({ x: 0, y: 0, k: 1 });
  const pts = useRef(new Map<number, Pt>());
  const drawing = useRef<number | null>(null);
  const local = (e: { clientX: number; clientY: number }): Pt => {
    const r = ref.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const fitView = useCallback(() => {
    const el = ref.current;
    if (!el || !box) return;
    const r = el.getBoundingClientRect();
    setView(fit(box, r.width, r.height));
  }, [box]);
  const fitted = useRef(false);
  useEffect(() => {
    if (fitted.current || !box) return;
    fitted.current = true;
    fitView();
  }, [box, fitView]);

  // Wheel needs a non-passive listener to stop the page scrolling while zooming.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const p = { x: e.clientX - r.left, y: e.clientY - r.top };
      if (e.ctrlKey || e.metaKey) setView((v) => zoomAt(v, Math.exp(-e.deltaY / 300), p));
      else setView((v) => ({ ...v, x: v.x - e.deltaX, y: v.y - e.deltaY }));
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, []);

  const end = (e: React.PointerEvent, cancel = false) => {
    pts.current.delete(e.pointerId);
    if (drawing.current === e.pointerId) {
      drawing.current = null;
      onDraw?.({ phase: cancel ? "cancel" : "end", p: toWorld(view, local(e)), pressure: e.pressure });
    }
  };

  return (
    <div style={{ position: "relative" }}>
      <svg
        ref={ref}
        role="img"
        aria-label={label}
        width="100%"
        style={{
          height,
          display: "block",
          touchAction: "none",
          background: "var(--color-card)",
          border: "1px solid var(--color-line)",
          borderRadius: 12,
          cursor: draw ? "crosshair" : "grab",
          userSelect: "none",
        }}
        onPointerDown={(e) => {
          (e.target as Element).setPointerCapture?.(e.pointerId);
          pts.current.set(e.pointerId, local(e));
          if (pts.current.size === 1 && draw && onDraw) {
            drawing.current = e.pointerId;
            onDraw({ phase: "start", p: toWorld(view, local(e)), pressure: e.pressure });
          } else if (pts.current.size === 2 && drawing.current != null) {
            // A second finger means pan/zoom: drop the stroke the first one started.
            onDraw?.({ phase: "cancel", p: { x: 0, y: 0 }, pressure: 0 });
            drawing.current = null;
          }
        }}
        onPointerMove={(e) => {
          const prev = pts.current.get(e.pointerId);
          if (!prev) return;
          const now = local(e);
          if (drawing.current === e.pointerId) {
            onDraw?.({ phase: "move", p: toWorld(view, now), pressure: e.pressure });
          } else if (pts.current.size === 2) {
            const [[ia, a], [ib, b]] = [...pts.current] as [[number, Pt], [number, Pt]];
            const a1 = ia === e.pointerId ? now : a!;
            const b1 = ib === e.pointerId ? now : b!;
            setView((v) => pinch(v, a!, b!, a1, b1));
          } else if (pts.current.size === 1) {
            setView((v) => ({ ...v, x: v.x + now.x - prev.x, y: v.y + now.y - prev.y }));
          }
          pts.current.set(e.pointerId, now);
        }}
        onPointerUp={(e) => end(e)}
        onPointerCancel={(e) => end(e, true)}
      >
        {background}
        <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>{children}</g>
      </svg>
      <div style={{ position: "absolute", right: 8, bottom: 8, display: "flex", gap: 4 }}>
        <Button aria-label="Zoom out" onClick={() => setView((v) => zoomAt(v, 1 / 1.25, centre(ref.current)))}>
          −
        </Button>
        <Button aria-label="Zoom in" onClick={() => setView((v) => zoomAt(v, 1.25, centre(ref.current)))}>
          +
        </Button>
        {box && <Button onClick={fitView}>Fit</Button>}
      </div>
    </div>
  );
}

const centre = (el: Element | null): Pt => {
  const r = el?.getBoundingClientRect();
  return r ? { x: r.width / 2, y: r.height / 2 } : { x: 0, y: 0 };
};
