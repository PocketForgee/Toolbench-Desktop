// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { memoryDb } from "../src/core/db";
import { History } from "../src/studios/kit/history";

describe("studio history", () => {
  it("undoes and redoes, and a new edit drops the redo branch", () => {
    const h = new History(0);
    h.push(1, null, 0);
    h.push(2, null, 10_000);
    expect(h.undo()).toBe(true);
    expect(h.now).toBe(1);
    expect(h.redo()).toBe(true);
    expect(h.now).toBe(2);
    h.undo();
    h.push(5, null, 20_000);
    expect(h.canRedo).toBe(false);
    expect([h.undo(), h.now, h.undo(), h.now, h.undo()]).toEqual([true, 1, true, 0, false]);
  });
  it("merges quick edits with one key, not with another or after a pause", () => {
    const h = new History("");
    h.push("h", "title", 0);
    h.push("he", "title", 300);
    h.push("hey", "title", 600);
    h.push("hey!", "body", 700);
    h.push("hey!!", "body", 5000);
    h.undo();
    expect(h.now).toBe("hey!");
    h.undo();
    expect(h.now).toBe("hey");
    h.undo();
    expect(h.now).toBe("");
  });
  it("keeps at most 100 steps", () => {
    const h = new History(0);
    for (let i = 1; i <= 150; i++) h.push(i, null, i * 10_000);
    let n = 0;
    while (h.undo()) n++;
    expect(n).toBe(100);
    expect(h.now).toBe(50);
  });
});

describe("memory store: docs and records", () => {
  it("saves, lists newest first, and deletes documents", async () => {
    const d = memoryDb();
    await d.docPut("a", "notes-markdown-local", "First", '{"t":1}', 1);
    await d.docPut("b", "kanban-board", "Board", "{}", 1);
    const t = await d.docPut("a", "notes-markdown-local", "First, edited", '{"t":2}', 1);
    expect((await d.docList(null)).map((x) => x.id)).toEqual(["a", "b"]);
    expect(await d.docGet("a")).toMatchObject({ title: "First, edited", body: '{"t":2}', updated: t });
    expect((await d.docList("kanban-board")).map((x) => x.id)).toEqual(["b"]);
    await d.docDelete("a");
    expect(await d.docGet("a")).toBeNull();
  });
  it("adds, replaces, ranges and deletes records", async () => {
    const d = memoryDb();
    const a = await d.recPut("weight-log-with-chart", null, 1000, '{"kg":70}');
    await d.recPut("weight-log-with-chart", null, 2000, '{"kg":71}');
    await d.recPut("blood-sugar-log", null, 1500, "{}");
    await d.recPut("weight-log-with-chart", a, 1000, '{"kg":69.5}');
    const list = await d.recList("weight-log-with-chart", 0, 5000);
    expect(list.map((r) => r.data)).toEqual(['{"kg":69.5}', '{"kg":71}']);
    expect(await d.recList("weight-log-with-chart", 1500, 5000)).toHaveLength(1);
    await d.recDelete(a);
    expect(await d.recList("weight-log-with-chart", 0, 5000)).toHaveLength(1);
  });
});
