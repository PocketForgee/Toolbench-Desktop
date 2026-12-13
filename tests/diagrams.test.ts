// The pure parts of the board and diagram studios: the canvas view, mind map edits and layout, Gantt scheduling,
// Kanban moves, flowchart code and whiteboard hit tests.
import { describe, expect, it } from "vitest";
import { fit, pinch, snap, toWorld, zoomAt } from "../src/studios/kit/view";
import * as M from "../src/studios/diagram/mindModel";
import { ganttCsv, ganttInner, schedule, type GanttDoc } from "../src/studios/diagram/ganttModel";
import * as K from "../src/studios/diagram/kanbanModel";
import * as F from "../src/studios/diagram/flow";
import * as B from "../src/studios/diagram/board";
import { wrap } from "../src/studios/diagram/svg";
import { sized } from "../src/studios/diagram/mermaid";

describe("canvas view", () => {
  it("zooms about the pointer and pinches about the fingers' midpoint", () => {
    const v = zoomAt({ x: 0, y: 0, k: 1 }, 2, { x: 100, y: 50 });
    expect(v).toEqual({ x: -100, y: -50, k: 2 });
    expect(toWorld(v, { x: 100, y: 50 })).toEqual({ x: 100, y: 50 });
    const p = pinch({ x: 0, y: 0, k: 1 }, { x: 0, y: 0 }, { x: 100, y: 0 }, { x: 10, y: 0 }, { x: 210, y: 0 });
    expect(p.k).toBe(2);
    expect(toWorld(p, { x: 110, y: 0 })).toEqual({ x: 50, y: 0 });
    expect(zoomAt({ x: 0, y: 0, k: 1 }, 1000, { x: 0, y: 0 }).k).toBe(8);
  });
  it("fits a box and snaps to a grid", () => {
    const v = fit({ x: 0, y: 0, w: 1000, h: 500 }, 548, 400, 24);
    expect(v.k).toBe(0.5);
    expect(v.x).toBe(24);
    expect(snap(13, 10, true)).toBe(10);
    expect(snap(13, 10, false)).toBe(13);
  });
});

describe("mind map", () => {
  const base = (): M.MindDoc => ({
    root: {
      id: "r",
      text: "Trip",
      kids: [
        { id: "a", text: "Stay", kids: [] },
        { id: "b", text: "Food", kids: [{ id: "c", text: "Street", kids: [] }] },
      ],
    },
  });
  it("adds, indents, outdents and removes", () => {
    let d = M.addSibling(base(), "a", "x");
    expect(d.root.kids.map((k) => k.id)).toEqual(["a", "x", "b"]);
    d = M.indent(d, "x");
    expect(d.root.kids[0]!.kids.map((k) => k.id)).toEqual(["x"]);
    d = M.outdent(d, "x");
    expect(d.root.kids.map((k) => k.id)).toEqual(["a", "x", "b"]);
    expect(M.indent(d, "a")).toBe(d);
    expect(M.remove(d, "r")).toBe(d);
    expect(M.walk(M.remove(d, "b").root).map((w) => w.n.id)).toEqual(["r", "a", "x"]);
    expect(M.toMarkdown(base())).toBe("# Trip\n- Stay\n- Food\n  - Street\n");
  });
  it("lays out columns by depth, a parent centred on its children", () => {
    const { nodes, box } = M.layout(base());
    const at = Object.fromEntries(nodes.map((n) => [n.id, n]));
    expect(at.a!.x).toBe(at.b!.x);
    expect(at.c!.x).toBeGreaterThan(at.b!.x + at.b!.w);
    expect(at.b!.y + at.b!.h / 2).toBeCloseTo(at.c!.y + at.c!.h / 2);
    expect(box.w).toBeGreaterThan(0);
    expect(M.mindSvg(base())).toMatch(/^<svg xmlns=.*Street.*<\/svg>$/);
  });
  it("escapes text in the SVG", () => {
    expect(M.mindSvg({ root: { id: "r", text: "<b>&", kids: [] } })).toContain("&lt;b&gt;&amp;");
  });
});

describe("gantt", () => {
  const d: GanttDoc = {
    title: "P",
    tasks: [
      { id: "a", name: "Plan", start: "2026-01-05", days: 5, done: 100 },
      { id: "b", name: "Build", start: "2000-01-01", days: 10, done: 30, after: "a" },
      { id: "c", name: "Ship", start: "2026-01-01", days: 0, done: 0, after: "b" },
    ],
  };
  it("starts 'after' tasks when their dependency ends, and survives cycles", () => {
    const s = schedule(d.tasks);
    expect(s.get("b")!.s).toBe(s.get("a")!.e);
    expect(s.get("c")!.e - s.get("c")!.s).toBe(0);
    const loop = schedule([
      { id: "x", name: "x", start: "2026-01-01", days: 2, done: 0, after: "y" },
      { id: "y", name: "y", start: "2026-01-01", days: 2, done: 0, after: "x" },
    ]);
    expect(loop.size).toBe(2);
  });
  it("writes CSV with end dates and draws a milestone and today's line", () => {
    expect(ganttCsv(d).split("\r\n")).toEqual([
      "Task,Start,End,Days,Done %,After",
      "Plan,2026-01-05,2026-01-09,5,100,",
      "Build,2026-01-10,2026-01-19,10,30,Plan",
      "Ship,2026-01-20,2026-01-20,0,0,Build",
      "",
    ]);
    const g = ganttInner(d, "2026-01-12");
    expect(g.inner).toContain('stroke="#c2410c"');
    expect(g.inner).toMatch(/<path d="M[\d.]+ \d+l8 8-8 8-8-8z"/);
    expect(ganttInner({ title: "", tasks: [] }).inner).toBe("");
  });
});

describe("kanban", () => {
  it("adds cards per line, moves them across and within columns", () => {
    let b = K.blankBoard();
    const [todo, doing] = b.cols;
    b = K.addCards(b, todo!.id, "One\n\nTwo");
    const [one, two] = b.cols[0]!.cards;
    expect(b.cols[0]!.cards.map((c) => c.text)).toEqual(["One", "Two"]);
    b = K.moveCard(b, two!.id, 0, -1);
    expect(b.cols[0]!.cards[0]!.id).toBe(two!.id);
    b = K.moveCard(b, one!.id, 1, 0);
    expect(b.cols[1]!.cards.map((c) => c.id)).toEqual([one!.id]);
    expect(K.moveCard(b, two!.id, -1, 0)).toBe(b);
    expect(K.find(b, one!.id)).toEqual({ ci: 1, ri: 0 });
    expect(K.moveCol(b, doing!.id, -1).cols[0]!.id).toBe(doing!.id);
    expect(K.toMarkdown(b)).toContain("## Doing (1)\n- One");
  });
});

describe("flowchart", () => {
  it("writes Mermaid with shapes, Yes/No arrows and escaped labels", () => {
    const f = F.blankFlow();
    f.steps[1]!.text = 'Say "hi" <now>';
    const code = F.toMermaid(f);
    expect(code.split("\n").slice(0, 9)).toEqual([
      "flowchart TD",
      '  n1(["Start"])',
      '  n2["Say #quot;hi#quot; #lt;now#gt;"]',
      '  n3{"Is it right?"}',
      '  n4(["Done"])',
      "  n1 --> n2",
      "  n2 --> n3",
      "  n3 -->|Yes| n4",
      "  n3 -->|No| n2",
    ]);
  });
  it("removes links to a deleted step and links an inserted one", () => {
    const f = F.blankFlow();
    const [a, b] = f.steps;
    const g = F.removeStep(f, b!.id);
    expect(g.steps[0]!.next).toBeUndefined();
    expect(g.steps.find((s) => s.shape === "decision")!.no).toBeUndefined();
    const h = F.insertStep(f, a!.id, "step", "new");
    expect(h.steps[0]!.next).toBe("new");
    expect(h.steps[1]).toMatchObject({ id: "new", next: b!.id });
  });
});

describe("whiteboard", () => {
  it("thins points, smooths paths and erases what it touches", () => {
    expect(B.addPoint([0, 0], 0.2, 0.3)).toEqual([0, 0]);
    expect(B.addPoint([0, 0], 3.14159, 2)).toEqual([0, 0, 3.1, 2]);
    expect(B.strokePath([0, 0, 10, 0, 20, 10, 30, 10])).toBe("M0 0Q10 0 15 5Q20 10 25 10L30 10");
    const pen: B.Ink = { t: "pen", c: "#000", w: 4, p: [0, 0, 100, 0] };
    expect(B.hits(pen, 50, 9, 8)).toBe(true);
    expect(B.hits(pen, 50, 12, 8)).toBe(false);
    const box: B.Ink = { t: "rect", c: "#000", w: 2, x1: 0, y1: 0, x2: 100, y2: 100 };
    expect(B.hits(box, 50, 50, 8)).toBe(false);
    expect(B.hits(box, 100, 50, 8)).toBe(true);
    const ring: B.Ink = { t: "ellipse", c: "#000", w: 2, x1: 0, y1: 0, x2: 100, y2: 100 };
    expect(B.hits(ring, 50, 50, 8)).toBe(false);
    expect(B.hits(ring, 50, 1, 8)).toBe(true);
  });
  it("bounds every kind of mark and exports SVG", () => {
    const items: B.Ink[] = [
      { t: "line", c: "#000", w: 2, x1: 10, y1: 10, x2: 50, y2: 30 },
      { t: "text", c: "#000", s: 20, x: 0, y: 100, text: "Hi & bye" },
    ];
    const b = B.bounds(items);
    expect(b.x).toBe(0);
    expect(b.y).toBe(8);
    expect(B.boardSvg({ title: "", bg: "plain", items })).toContain("Hi &amp; bye");
    expect(B.bounds([])).toEqual({ x: 0, y: 0, w: 800, h: 600 });
  });
});

describe("svg helpers", () => {
  it("wraps text and sizes Mermaid output from its viewBox", () => {
    expect(wrap("the quick brown fox jumps", 10)).toEqual(["the quick", "brown fox", "jumps"]);
    expect(wrap("abcdefghijkl", 5)).toEqual(["abcde", "fghij", "kl"]);
    expect(sized('<svg id="m" width="100%" viewBox="0 0 120.5 80" style="max-width: 120px;">')).toBe(
      '<svg width="121" height="80" id="m" viewBox="0 0 120.5 80" style="max-width: 120px;">',
    );
  });
});
