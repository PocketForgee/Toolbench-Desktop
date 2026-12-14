// Zoom and pan for any picture, page stack or video: two-finger pinch (1× to 5×), double tap for 2.5× at the
// tap and back, drag to move once zoomed, Ctrl + wheel on a desktop, and a − / Fit / + bar for one hand.
// At 1× one finger scrolls the page as usual; only zoomed in does a drag move the picture. The transform is
// written straight to the element during a gesture, so a 100-page PDF doesn't re-render on every frame.
import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import { Icon } from "../design/Icon";

const MAX = 5;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

type T = { s: number; x: number; y: number };

/** Keeps a zoom of a w × h view covering it: scale 1 to 5, no gap at any edge. */
export function fitT(n: T, w: number, h: number): T {
  const s = clamp(n.s, 1, MAX);
  return { s, x: clamp(n.x, w - w * s, 0), y: clamp(n.y, h - h * s, 0) };
}

export function ZoomView({
  children,
  className,
  style,
  bar = true,
  dark,
  extra,
  onSettle,
}: {
  /** The content, or a function of the settled scale (a video hides its own controls while zoomed). */
  children: ReactNode | ((scale: number) => ReactNode);
  className?: string;
  style?: CSSProperties;
  /** The − / Fit / + bar under the view. */
  bar?: boolean;
  dark?: boolean;
  /** More buttons for the bar (a video's play and pause). */
  extra?: ReactNode;
  /** The scale once a gesture ends: a page viewer redraws sharper. */
  onSettle?: (scale: number) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const t = useRef<T>({ s: 1, x: 0, y: 0 });
  const [scale, setScale] = useState(1);
  const settle = useRef(onSettle);
  useEffect(() => {
    settle.current = onSettle;
  }, [onSettle]);
  const label = useId();

  // Keeps the content covering the view: no gaps at the edges once zoomed.
  const put = (n: T, animate = false) => {
    const el = inner.current;
    const b = box.current;
    if (!el || !b) return;
    const { s, x, y } = (t.current = fitT(n, b.clientWidth, b.clientHeight));
    el.style.transition = animate ? "transform 160ms cubic-bezier(0.22, 1, 0.36, 1)" : "none";
    el.style.transform = s === 1 ? "" : `translate(${x}px, ${y}px) scale(${s})`;
  };
  const done = () => {
    if (t.current.s < 1.02) put({ s: 1, x: 0, y: 0 }, true);
    setScale(t.current.s);
    settle.current?.(t.current.s);
  };
  /** Zoom to `s` keeping the point (px, py) of the view still. */
  const zoomAt = (s: number, px: number, py: number, animate = true) => {
    const c = t.current;
    const k = clamp(s, 1, MAX) / c.s;
    put({ s: c.s * k, x: px - (px - c.x) * k, y: py - (py - c.y) * k }, animate);
  };
  const step = (k: number) => {
    const b = box.current!;
    zoomAt(t.current.s * k, b.clientWidth / 2, Math.min(b.clientHeight, innerHeight) / 2);
    done();
  };

  useEffect(() => {
    const b = box.current;
    if (!b) return;
    const local = (cx: number, cy: number) => {
      const r = b.getBoundingClientRect();
      return [cx - r.left, cy - r.top] as const;
    };
    let pinch: { d: number; mx: number; my: number; start: T } | null = null;
    let pan: { x: number; y: number; start: T } | null = null;
    let tap = { at: 0, x: 0, y: 0 };
    let moved = false;

    const dist = (e: TouchEvent) => {
      const [a, c] = [e.touches[0]!, e.touches[1]!];
      return Math.hypot(a.clientX - c.clientX, a.clientY - c.clientY);
    };
    const mid = (e: TouchEvent) => {
      const [a, c] = [e.touches[0]!, e.touches[1]!];
      return local((a.clientX + c.clientX) / 2, (a.clientY + c.clientY) / 2);
    };
    // A finger on something that drags by itself (a crop box) is left alone.
    const own = (e: Event) => !!(e.target as Element).closest?.("[data-nozoom]");

    const start = (e: TouchEvent) => {
      moved = false;
      if (e.touches.length === 2) {
        e.preventDefault();
        const [mx, my] = mid(e);
        pinch = { d: dist(e), mx, my, start: { ...t.current } };
        pan = null;
      } else if (e.touches.length === 1 && t.current.s > 1 && !own(e)) {
        e.preventDefault();
        pan = { x: e.touches[0]!.clientX, y: e.touches[0]!.clientY, start: { ...t.current } };
      }
    };
    const move = (e: TouchEvent) => {
      moved = true;
      if (pinch && e.touches.length === 2) {
        e.preventDefault();
        const [mx, my] = mid(e);
        const s = clamp((pinch.start.s * dist(e)) / pinch.d, 1, MAX);
        const k = s / pinch.start.s;
        put({ s, x: mx - (pinch.mx - pinch.start.x) * k, y: my - (pinch.my - pinch.start.y) * k });
      } else if (pan && e.touches.length === 1) {
        e.preventDefault();
        const p = e.touches[0]!;
        put({ s: pan.start.s, x: pan.start.x + p.clientX - pan.x, y: pan.start.y + p.clientY - pan.y });
      }
    };
    const end = (e: TouchEvent) => {
      if (pinch && e.touches.length === 1 && t.current.s > 1) {
        // One finger lifted: carry on moving with the other.
        const p = e.touches[0]!;
        pan = { x: p.clientX, y: p.clientY, start: { ...t.current } };
        pinch = null;
        return;
      }
      if (e.touches.length) return;
      const wasGesture = !!pinch || (!!pan && moved);
      pinch = null;
      pan = null;
      if (wasGesture) return done();
      // Double tap: 2.5× at the tap, or back to fit.
      const p = e.changedTouches[0];
      if (!p || moved || own(e)) return;
      const now = Date.now();
      const [x, y] = local(p.clientX, p.clientY);
      if (now - tap.at < 300 && Math.hypot(x - tap.x, y - tap.y) < 30) {
        e.preventDefault();
        if (t.current.s > 1) put({ s: 1, x: 0, y: 0 }, true);
        else zoomAt(2.5, x, y);
        tap = { at: 0, x: 0, y: 0 };
        done();
      } else tap = { at: now, x, y };
    };
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      const [x, y] = local(e.clientX, e.clientY);
      zoomAt(t.current.s * (e.deltaY < 0 ? 1.15 : 0.87), x, y, false);
      done();
    };
    // Mouse: drag to move when zoomed, double click to toggle.
    let mouse: { x: number; y: number; start: T } | null = null;
    const down = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || t.current.s === 1 || own(e)) return;
      mouse = { x: e.clientX, y: e.clientY, start: { ...t.current } };
      b.setPointerCapture(e.pointerId);
    };
    const drag = (e: PointerEvent) =>
      mouse &&
      put({ s: mouse.start.s, x: mouse.start.x + e.clientX - mouse.x, y: mouse.start.y + e.clientY - mouse.y });
    const up = () => (mouse = null);
    const dbl = (e: MouseEvent) => {
      if (own(e)) return;
      const [x, y] = local(e.clientX, e.clientY);
      if (t.current.s > 1) put({ s: 1, x: 0, y: 0 }, true);
      else zoomAt(2.5, x, y);
      done();
    };
    b.addEventListener("touchstart", start, { passive: false });
    b.addEventListener("touchmove", move, { passive: false });
    b.addEventListener("touchend", end, { passive: false });
    b.addEventListener("touchcancel", end);
    b.addEventListener("wheel", wheel, { passive: false });
    b.addEventListener("pointerdown", down);
    b.addEventListener("pointermove", drag);
    b.addEventListener("pointerup", up);
    b.addEventListener("dblclick", dbl);
    return () => {
      b.removeEventListener("touchstart", start);
      b.removeEventListener("touchmove", move);
      b.removeEventListener("touchend", end);
      b.removeEventListener("touchcancel", end);
      b.removeEventListener("wheel", wheel);
      b.removeEventListener("pointerdown", down);
      b.removeEventListener("pointermove", drag);
      b.removeEventListener("pointerup", up);
      b.removeEventListener("dblclick", dbl);
    };
    // put/zoomAt/done only touch refs and a state setter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className={"zoomwrap" + (dark ? " dark" : "")}>
      <div
        ref={box}
        className={"zoomview" + (className ? " " + className : "")}
        style={{ ...style, touchAction: scale > 1 ? "none" : "pan-y", cursor: scale > 1 ? "grab" : undefined }}
        tabIndex={0}
        role="group"
        aria-describedby={label}
        onKeyDown={(e) => {
          if (e.key === "+" || e.key === "=") step(1.5);
          else if (e.key === "-") step(1 / 1.5);
          else if (e.key === "0") step(0);
          else return;
          e.preventDefault();
        }}
      >
        <div ref={inner} className="zoominner">
          {typeof children === "function" ? children(scale) : children}
        </div>
      </div>
      <span id={label} className="vh">
        Pinch or double tap to zoom; plus and minus keys too.
      </span>
      {bar && (
        <div className="zoombar">
          {extra}
          <button
            type="button"
            className="ibtn"
            aria-label="Zoom out"
            disabled={scale <= 1}
            onClick={() => step(1 / 1.5)}
          >
            <Icon name="minus" size={20} />
          </button>
          <button type="button" className="zoomfit num" onClick={() => step(0)} aria-label="Fit to the screen">
            {scale > 1 ? `${Math.round(scale * 100)}%` : "Fit"}
          </button>
          <button type="button" className="ibtn" aria-label="Zoom in" disabled={scale >= MAX} onClick={() => step(1.5)}>
            <Icon name="plus" size={20} />
          </button>
        </div>
      )}
    </div>
  );
}

/** A full-screen look at one picture (or anything), zoomable; Back or Esc closes it. */
export function Lightbox({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose(): void;
  title: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal?.();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} className="lightbox" aria-label={title} onClose={onClose}>
      {open && (
        <>
          <div className="lb-head">
            <span>{title}</span>
            <button type="button" className="ibtn" aria-label="Close" onClick={onClose}>
              <Icon name="x" size={22} />
            </button>
          </div>
          <ZoomView className="lb-view" dark>
            {children}
          </ZoomView>
        </>
      )}
    </dialog>
  );
}

/**
 * Pinch and double tap for a view that zooms by laying itself out again (the PDF pages, drawn sharp at each size)
 * instead of by a transform. During the pinch the element is scaled for feedback; at the end `set` gets the new
 * zoom and the page scrolls so the point under the fingers stays put. Scrolling stays native at every zoom.
 */
export function usePinch(
  ref: RefObject<HTMLElement | null>,
  zoom: number,
  set: (z: number) => void,
  /** Whether the element is on screen yet: the listeners attach when it is. */
  live: boolean,
) {
  const min = 0.5;
  const max = MAX;
  const z = useRef(zoom);
  useEffect(() => {
    z.current = zoom;
  }, [zoom]);
  const apply = useRef(set);
  useEffect(() => {
    apply.current = set;
  }, [set]);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let p: { d: number; mx: number; my: number } | null = null;
    let k = 1;
    let tap = { at: 0, x: 0, y: 0 };
    let moved = false;
    const dist = (e: TouchEvent) =>
      Math.hypot(e.touches[0]!.clientX - e.touches[1]!.clientX, e.touches[0]!.clientY - e.touches[1]!.clientY);
    /** Zoom to `nz`, keeping the screen point (mx, my) over the same spot of the content. */
    const to = (nz: number, mx: number, my: number) => {
      nz = clamp(nz, min, max);
      const r = nz / z.current;
      if (Math.abs(r - 1) < 0.01) return;
      const box = el.getBoundingClientRect();
      const x = mx - box.left;
      const y = my - box.top;
      const left = el.scrollLeft;
      apply.current(nz);
      // The element scrolls sideways itself; the page scrolls it up and down.
      requestAnimationFrame(() => {
        window.scrollBy(0, y * r - y);
        el.scrollLeft = (left + x) * r - x;
      });
    };
    const start = (e: TouchEvent) => {
      moved = false;
      if (e.touches.length !== 2) return;
      e.preventDefault();
      p = {
        d: dist(e),
        mx: (e.touches[0]!.clientX + e.touches[1]!.clientX) / 2,
        my: (e.touches[0]!.clientY + e.touches[1]!.clientY) / 2,
      };
      k = 1;
    };
    const move = (e: TouchEvent) => {
      moved = true;
      if (!p || e.touches.length !== 2) return;
      e.preventDefault();
      k = clamp((z.current * dist(e)) / p.d, min, max) / z.current;
      const r = el.getBoundingClientRect();
      el.style.transformOrigin = `${p.mx - r.left}px ${p.my - r.top}px`;
      el.style.transform = `scale(${k})`;
    };
    const end = (e: TouchEvent) => {
      if (p) {
        if (e.touches.length) return;
        el.style.transform = "";
        const { mx, my } = p;
        p = null;
        to(z.current * k, mx, my);
        return;
      }
      const t = e.changedTouches[0];
      if (!t || moved || e.touches.length) return;
      const now = Date.now();
      if (now - tap.at < 300 && Math.hypot(t.clientX - tap.x, t.clientY - tap.y) < 30) {
        e.preventDefault();
        to(z.current > 1.05 ? 1 : 2.5, t.clientX, t.clientY);
        tap = { at: 0, x: 0, y: 0 };
      } else tap = { at: now, x: t.clientX, y: t.clientY };
    };
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      to(z.current * (e.deltaY < 0 ? 1.15 : 0.87), e.clientX, e.clientY);
    };
    el.addEventListener("touchstart", start, { passive: false });
    el.addEventListener("touchmove", move, { passive: false });
    el.addEventListener("touchend", end, { passive: false });
    el.addEventListener("wheel", wheel, { passive: false });
    return () => {
      el.removeEventListener("touchstart", start);
      el.removeEventListener("touchmove", move);
      el.removeEventListener("touchend", end);
      el.removeEventListener("wheel", wheel);
    };
  }, [ref, live, max]);
}
