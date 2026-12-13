// Mermaid, loaded only when a diagram studio opens. Drawn with strict security (no script, no HTML in labels) and
// shown as an <img>, so a diagram can't run code or restyle the app.
import type { Mermaid } from "mermaid";

let mm: Promise<Mermaid> | null = null;
let n = 0;

const load = () =>
  (mm ??= import("mermaid").then(({ default: m }) => {
    m.initialize({
      startOnLoad: false,
      securityLevel: "strict",
      theme: "neutral",
      htmlLabels: false,
      flowchart: { htmlLabels: false },
      fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
    });
    return m;
  }));

/** Gives the SVG a real width and height from its viewBox, so it draws at size in an <img> and a PNG. */
export function sized(svg: string) {
  const vb = /viewBox="[-\d.]+ [-\d.]+ ([\d.]+) ([\d.]+)"/.exec(svg);
  if (!vb) return svg;
  return svg
    .replace(/<svg([^>]*?)\swidth="[^"]*"/, "<svg$1")
    .replace(/<svg/, `<svg width="${Math.ceil(+vb[1]!)}" height="${Math.ceil(+vb[2]!)}"`);
}

/** The diagram as an SVG file, or an Error with Mermaid's message (first line) when the code is wrong. */
export async function renderMermaid(code: string): Promise<string> {
  const m = await load();
  try {
    await m.parse(code);
    const { svg } = await m.render(`utk-mmd-${++n}`, code);
    return sized(svg);
  } catch (e) {
    const msg = (e instanceof Error ? e.message : String(e)).split("\n").filter(Boolean).slice(0, 3).join(" ");
    throw new Error(msg || "Mermaid couldn't read this diagram.", { cause: e });
  } finally {
    // Mermaid leaves a measuring element behind when a render fails.
    document.getElementById(`dutk-mmd-${n}`)?.remove();
  }
}

export const svgUrl = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
