// Dead Pixel & Screen Test: full-screen solid colours (tap for the next), plus a gradient for banding and a fine
// checkerboard for sharpness. A stuck pixel stays one colour on every screen; a dead one stays black.
import { PC } from "../../ui/motion";
import { useEffect, useRef, useState } from "react";
import { useNoAd } from "../../core/store";
import { About, type AnyDef } from "../../templates/common";
import { Button } from "../../ui/kit";

const SCREENS: [string, string][] = [
  ["Black", "#000000"],
  ["White", "#ffffff"],
  ["Red", "#ff0000"],
  ["Green", "#00ff00"],
  ["Blue", "#0000ff"],
  ["Grey", "#808080"],
  ["Gradient", "linear-gradient(90deg, #000, #fff)"],
  ["Checkerboard", "repeating-conic-gradient(#000 0 25%, #fff 0 50%) 0 0 / 4px 4px"],
];

export default function ScreenTest({ def }: { def: AnyDef }) {
  const [i, setI] = useState<number | null>(null);
  useNoAd(i !== null);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (i == null) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") setI(null);
      else if (e.key === "ArrowRight" || e.key === " ") setI((n) => ((n ?? 0) + 1) % SCREENS.length);
      else if (e.key === "ArrowLeft") setI((n) => ((n ?? 0) + SCREENS.length - 1) % SCREENS.length);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [i]);
  useEffect(() => {
    if (i == null) {
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    } else if (!document.fullscreenElement) void box.current?.requestFullscreen?.().catch(() => {});
  }, [i]);

  if (i != null) {
    const [name, bg] = SCREENS[i]!;
    return (
      <div
        ref={box}
        role="dialog"
        aria-label={`${name} screen`}
        onClick={() => setI(i + 1 < SCREENS.length ? i + 1 : null)}
        onContextMenu={(e) => {
          e.preventDefault();
          setI(null);
        }}
        style={{ position: "fixed", inset: 0, zIndex: 60, background: bg, cursor: "none" }}
      />
    );
  }
  return (
    <main className="main screen">
      <About def={def} />
      <ol className="list swatches">
        {SCREENS.map(([n, b]) => (
          <li key={n}>
            {PC && <i style={{ background: b }} />}
            {n}
          </li>
        ))}
      </ol>
      <p className="what">
        Tap (or press →) for the next screen; after the last one you're back here. Esc or a long press leaves early.
        Clean the screen first so dust isn't mistaken for a pixel.
      </p>
      <Button variant="primary" onClick={() => setI(0)}>
        Start
      </Button>
    </main>
  );
}
