// One PDF page as a picture, drawn by the engine when it scrolls into view, with an SVG layer on top in the
// page's own points (viewBox = the page as seen), so marks, boxes and search hits line up at any size.
import { useEffect, useRef, useState, type ReactNode, type RefObject, type SVGProps } from "react";
import type { FileRef } from "../../core/types";
import { errorText } from "../../templates/common";
import { dpiFor, pageUrl, type Size } from "./core";
import { pageBox } from "../../core/page";

/** An element's width in CSS pixels, kept up to date. */
export function useWidth(ref: RefObject<HTMLElement | null>): number {
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    setW(el.clientWidth);
    return () => ro.disconnect();
  }, [ref]);
  return w;
}

type Props = {
  file: FileRef;
  /** From 1. */
  page: number;
  size: Size;
  /** Shown width in CSS pixels. */
  width: number;
  /** Drawn sharper than shown (zoomed views). */
  sharp?: number;
  dark?: boolean;
  /** Extra turn for the picture only (page organiser). */
  turn?: number;
  label?: string;
  overlay?: ReactNode;
  svg?: SVGProps<SVGSVGElement>;
  eager?: boolean;
};

export default function Page({
  file,
  page,
  size,
  width,
  sharp = 1,
  dark,
  turn = 0,
  label,
  overlay,
  svg,
  eager,
}: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(!!eager);
  const [url, setUrl] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const px = Math.round(width * Math.min(2, window.devicePixelRatio || 1) * sharp);
  // Steps of 64 px, so small zoom changes reuse a picture.
  const dpi = dpiFor(size, Math.ceil(px / 64) * 64);

  useEffect(() => {
    if (near || !box.current) return;
    const io = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && setNear(true), {
      root: pageBox(),
      rootMargin: "600px 0px",
    });
    io.observe(box.current);
    return () => io.disconnect();
  }, [near]);

  useEffect(() => {
    if (!near) return;
    let live = true;
    pageUrl(file, page, dpi)
      .then((u) => live && (setUrl(u), setErr(null)))
      .catch((e) => live && setErr(errorText(e)));
    return () => {
      live = false;
    };
  }, [near, file, page, dpi]);

  const sideways = turn % 180 !== 0;
  const shownH = (width * (sideways ? size.w : size.h)) / (sideways ? size.h : size.w);
  return (
    <div
      ref={box}
      role="img"
      aria-label={label ?? `Page ${page}`}
      style={{
        position: "relative",
        width,
        height: shownH,
        background: dark ? "#111" : "#fff",
        boxShadow: "0 1px 3px rgba(0,0,0,.25)",
        overflow: "hidden",
        flex: "none",
      }}
    >
      <div
        style={{
          position: "absolute",
          left: "50%",
          top: "50%",
          width: sideways ? shownH : width,
          height: sideways ? width : shownH,
          transform: `translate(-50%, -50%) rotate(${turn}deg)`,
        }}
      >
        {url && (
          <img
            src={url}
            alt=""
            draggable={false}
            style={{
              width: "100%",
              height: "100%",
              display: "block",
              filter: dark ? "invert(1) hue-rotate(180deg)" : undefined,
            }}
          />
        )}
        {(overlay || svg) && (
          <svg
            viewBox={`0 0 ${size.w} ${size.h}`}
            preserveAspectRatio="none"
            {...svg}
            style={{ position: "absolute", inset: 0, width: "100%", height: "100%", ...svg?.style }}
          >
            {overlay}
          </svg>
        )}
      </div>
      {!url && (
        <span className="what" style={{ position: "absolute", left: 8, top: 4, color: err ? "#b3261e" : undefined }}>
          {err ?? page}
        </span>
      )}
    </div>
  );
}
