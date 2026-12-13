// Mind Map: a tree edited as an outline and drawn left to right, each main branch in its own colour.
import { esc, FONT, INK, PASTELS, svgDoc, textW, wrap } from "./svg";

export type MNode = { id: string; text: string; kids: MNode[] };
export type MindDoc = { root: MNode };

let seq = 0;
export const nodeId = () => `n${Date.now().toString(36)}${(seq++).toString(36)}`;

export const blankMind = (): MindDoc => ({
  root: { id: "root", text: "Main idea", kids: [1, 2, 3].map((i) => ({ id: nodeId(), text: `Idea ${i}`, kids: [] })) },
});

/** Every node with its parent and index, depth first. */
export function walk(root: MNode) {
  const out: { n: MNode; parent: MNode | null; i: number; depth: number }[] = [];
  const go = (n: MNode, parent: MNode | null, i: number, depth: number) => {
    out.push({ n, parent, i, depth });
    n.kids.forEach((k, j) => go(k, n, j, depth + 1));
  };
  go(root, null, 0, 0);
  return out;
}

/** A copy of the tree with `fn` applied to the node `id`'s parent's kids list (or the node itself). */
function mapTree(n: MNode, fn: (n: MNode) => MNode): MNode {
  const m = fn(n);
  return { ...m, kids: m.kids.map((k) => mapTree(k, fn)) };
}

export const setText = (d: MindDoc, id: string, text: string): MindDoc => ({
  root: mapTree(d.root, (n) => (n.id === id ? { ...n, text } : n)),
});
export const addChild = (d: MindDoc, id: string, newId = nodeId()): MindDoc => ({
  root: mapTree(d.root, (n) => (n.id === id ? { ...n, kids: [...n.kids, { id: newId, text: "", kids: [] }] } : n)),
});
export function addSibling(d: MindDoc, id: string, newId = nodeId()): MindDoc {
  if (id === d.root.id) return addChild(d, id, newId);
  return {
    root: mapTree(d.root, (n) => {
      const i = n.kids.findIndex((k) => k.id === id);
      if (i < 0) return n;
      const kids = [...n.kids];
      kids.splice(i + 1, 0, { id: newId, text: "", kids: [] });
      return { ...n, kids };
    }),
  };
}
export const remove = (d: MindDoc, id: string): MindDoc =>
  id === d.root.id ? d : { root: mapTree(d.root, (n) => ({ ...n, kids: n.kids.filter((k) => k.id !== id) })) };

/** Makes a node the last child of the sibling before it. */
export function indent(d: MindDoc, id: string): MindDoc {
  const w = walk(d.root).find((x) => x.n.id === id);
  if (!w?.parent || w.i === 0) return d;
  const prev = w.parent.kids[w.i - 1]!;
  return {
    root: mapTree(d.root, (n) => {
      if (n.id === w.parent!.id) return { ...n, kids: n.kids.filter((k) => k.id !== id) };
      if (n.id === prev.id) return { ...n, kids: [...n.kids, w.n] };
      return n;
    }),
  };
}

/** Makes a node the sibling just after its parent. */
export function outdent(d: MindDoc, id: string): MindDoc {
  const all = walk(d.root);
  const w = all.find((x) => x.n.id === id);
  const p = w?.parent && all.find((x) => x.n.id === w.parent!.id);
  if (!w || !p?.parent) return d;
  return {
    root: mapTree(d.root, (n) => {
      if (n.id === p.n.id) return { ...n, kids: n.kids.filter((k) => k.id !== id) };
      if (n.id === p.parent!.id) {
        const kids = [...n.kids];
        kids.splice(p.i + 1, 0, w.n);
        return { ...n, kids };
      }
      return n;
    }),
  };
}

export const toMarkdown = (d: MindDoc) =>
  walk(d.root)
    .map(({ n, depth }) => (depth === 0 ? `# ${n.text}` : `${"  ".repeat(depth - 1)}- ${n.text}`))
    .join("\n") + "\n";

export type Placed = {
  id: string;
  lines: string[];
  x: number;
  y: number;
  w: number;
  h: number;
  depth: number;
  color: string;
};

const GAP_X = 56;
const GAP_Y = 12;
const LINE_H = 18;

/** Places each node: leaves stack down, a parent sits at the middle of its children, columns by depth. */
export function layout(d: MindDoc) {
  const placed = new Map<string, Placed>();
  const links: [Placed, Placed][] = [];
  const colW: number[] = [];
  const size = (n: MNode, depth: number) => {
    const lines = wrap(n.text || " ", depth === 0 ? 22 : 26);
    const w = Math.max(60, ...lines.map((l) => textW(l, depth === 0 ? 16 : 14))) + 24;
    colW[depth] = Math.max(colW[depth] ?? 0, w);
    return { lines, w, h: lines.length * LINE_H + 14 };
  };
  const sized = new Map<string, ReturnType<typeof size>>();
  for (const { n, depth } of walk(d.root)) sized.set(n.id, size(n, depth));
  const colX = colW.map((_, i) => colW.slice(0, i).reduce((a, b) => a + b + GAP_X, 0));
  let y = 0;
  const place = (n: MNode, depth: number, color: string): Placed => {
    const s = sized.get(n.id)!;
    const kids = n.kids.map((k, i) => place(k, depth + 1, depth === 0 ? PASTELS[i % PASTELS.length]! : color));
    let top: number;
    if (!kids.length) {
      top = y;
      y += s.h + GAP_Y;
    } else top = (kids[0]!.y + kids[kids.length - 1]!.y + kids[kids.length - 1]!.h) / 2 - s.h / 2;
    const p: Placed = { id: n.id, lines: s.lines, x: colX[depth]!, y: top, w: s.w, h: s.h, depth, color };
    placed.set(n.id, p);
    for (const k of kids) links.push([p, k]);
    return p;
  };
  place(d.root, 0, "#e9e4d8");
  const all = [...placed.values()];
  const box = {
    x: 0,
    y: Math.min(...all.map((p) => p.y)),
    w: Math.max(...all.map((p) => p.x + p.w)),
    h: Math.max(...all.map((p) => p.y + p.h)) - Math.min(...all.map((p) => p.y)),
  };
  return { nodes: all, links, box };
}

/** The drawing as SVG markup (without the outer <svg>), for the screen and for export. */
export function mindInner(d: MindDoc, selected?: string) {
  const { nodes, links } = layout(d);
  const paths = links
    .map(([a, b]) => {
      const [x1, y1, x2, y2] = [a.x + a.w, a.y + a.h / 2, b.x, b.y + b.h / 2];
      const mx = (x1 + x2) / 2;
      return `<path d="M${x1} ${y1}C${mx} ${y1} ${mx} ${y2} ${x2} ${y2}" fill="none" stroke="${b.color}" stroke-width="${a.depth === 0 ? 3 : 2}"/>`;
    })
    .join("");
  const boxes = nodes
    .map((p) => {
      const size = p.depth === 0 ? 16 : 14;
      const text = p.lines
        .map(
          (l, i) =>
            `<text pointer-events="none" x="${p.x + 12}" y="${p.y + 7 + (i + 1) * LINE_H - 4}" font-size="${size}" ${p.depth === 0 ? 'font-weight="600"' : ""} fill="${INK}">${esc(l)}</text>`,
        )
        .join("");
      const sel = p.id === selected ? ` stroke="${INK}" stroke-width="2"` : "";
      return `<rect data-id="${p.id}" x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" rx="10" fill="${p.color}"${sel}/>${text}`;
    })
    .join("");
  return `<g ${FONT}>${paths}${boxes}</g>`;
}

export const mindSvg = (d: MindDoc) => svgDoc(layout(d).box, mindInner(d));
