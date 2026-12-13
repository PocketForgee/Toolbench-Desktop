// Draws Mermaid code (after a short pause in typing) and shows it with pan and zoom, or the error.
import { useEffect, useState } from "react";
import { PanZoom } from "../kit/PanZoom";
import { renderMermaid, svgUrl } from "./mermaid";

export function useMermaid(code: string) {
  const [got, setGot] = useState<{ code: string; svg?: string; err?: string } | null>(null);
  useEffect(() => {
    let live = true;
    const t = setTimeout(() => {
      renderMermaid(code).then(
        (svg) => live && setGot({ code, svg }),
        (e: unknown) => live && setGot({ code, err: e instanceof Error ? e.message : String(e) }),
      );
    }, 350);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [code]);
  return got;
}

export function MermaidView({ got, label }: { got: ReturnType<typeof useMermaid>; label: string }) {
  // Keep the last good drawing on screen while there's an error to fix.
  const [last, setLast] = useState<string | null>(null);
  if (got?.svg && got.svg !== last) setLast(got.svg);
  const svg = got?.svg ?? last;
  const size = svg ? /width="(\d+)" height="(\d+)"/.exec(svg) : null;
  const [w, h] = size ? [+size[1]!, +size[2]!] : [0, 0];
  return (
    <>
      {got?.err && (
        <p className="err-inline" role="alert">
          {got.err}
        </p>
      )}
      {svg ? (
        <PanZoom key={`${w}x${h}`} label={label} box={{ x: 0, y: 0, w, h }} height="45vh">
          <image href={svgUrl(svg)} x={0} y={0} width={w} height={h} />
        </PanZoom>
      ) : (
        <div style={{ height: "45vh", display: "grid", placeItems: "center" }} aria-busy={!got}>
          <span className="what">{got ? "" : "Drawing…"}</span>
        </div>
      )}
    </>
  );
}
