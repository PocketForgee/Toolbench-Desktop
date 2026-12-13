// @vitest-environment happy-dom
// The pure parts of the notes and list studios: list edits, text and PDF output, titles.
import { describe, expect, it } from "vitest";
import * as L from "../src/studios/notes/list";
import { planPdf, type Plan } from "../src/studios/notes/plan";
import { noteTitle, words } from "../src/studios/notes/Notes";
import { entryTitle } from "../src/studios/notes/Journal";

const list = (): L.ItemList =>
  L.addLines({ title: "Trip", items: [] }, "Docs:\nPassport\n\n  Tickets  \nClothes:\nSocks");

describe("lists", () => {
  it("adds one item a line, sections for lines ending in a colon", () => {
    const l = list();
    expect(l.items.map((i) => [i.text, !!i.head])).toEqual([
      ["Docs", true],
      ["Passport", false],
      ["Tickets", false],
      ["Clothes", true],
      ["Socks", false],
    ]);
    expect(new Set(l.items.map((i) => i.id)).size).toBe(5);
    expect(L.addLines(l, "  \n ").items).toHaveLength(5);
  });
  it("ticks, counts, clears done and unticks without touching sections", () => {
    let l = list();
    const [, pass, tix] = l.items;
    l = L.toggle(L.toggle(l, pass!.id), tix!.id);
    expect(L.progress(l)).toEqual({ done: 2, all: 3 });
    expect(L.clearDone(l).items.map((i) => i.text)).toEqual(["Docs", "Clothes", "Socks"]);
    expect(L.progress(L.untickAll(l))).toEqual({ done: 0, all: 3 });
  });
  it("moves within bounds and edits by id", () => {
    const l = list();
    const first = l.items[0]!.id;
    expect(L.move(l, first, -1)).toBe(l);
    expect(L.move(l, first, 1).items[1]!.id).toBe(first);
    expect(L.edit(l, first, { text: "Papers" }).items[0]!.text).toBe("Papers");
    expect(L.remove(l, first).items).toHaveLength(4);
  });
  it("writes text and a PDF page with tick boxes", () => {
    const l = L.toggle(list(), list().items[1]!.id);
    const t = L.toText(L.edit(l, l.items[1]!.id, { done: true, due: "2026-12-20" }));
    expect(t).toBe("Trip\n\nDocs\n[x] Passport (due 2026-12-20)\n[ ] Tickets\n\nClothes\n[ ] Socks\n");
    const pdf = L.toPdf(l, "Trip");
    expect(pdf.blocks).toHaveLength(6);
    expect(pdf.blocks[1]).toMatchObject({ text: "Docs", bold: true });
  });
  it("every starter checklist has sections or items", () => {
    for (const [name, text] of Object.entries(L.TEMPLATES)) {
      const l = L.addLines({ title: name, items: [] }, text);
      expect(L.progress(l).all, name).toBeGreaterThan(5);
    }
  });
});

describe("titles and pages", () => {
  it("a note's title falls back to its first line", () => {
    expect(noteTitle({ title: "", body: "\n## Shopping list\n- milk" })).toBe("Shopping list");
    expect(noteTitle({ title: " Ideas ", body: "x" })).toBe("Ideas");
    expect(words("Hello, world! It's 2026.")).toBe(4);
  });
  it("a journal entry is titled by its date and first line", () => {
    expect(entryTitle({ date: "2026-12-14", mood: "", body: "\nGood day at work\nmore" })).toBe(
      "2026-12-14 · Good day at work",
    );
    expect(entryTitle({ date: "2026-12-14", mood: "", body: "" })).toBe("2026-12-14");
  });
  it("the daily plan prints every hour of the day", () => {
    const p: Plan = {
      date: "2026-12-14",
      top: ["Ship", "", ""],
      done: [true, false, false],
      hours: { 9: "Standup" },
      notes: "",
      start: 7,
      end: 21,
    };
    const doc = planPdf(p);
    const table = doc.blocks.find((b) => b.type === "table");
    expect(table && table.type === "table" && table.rows.length).toBe(15);
    expect(table && table.type === "table" && table.rows[2]).toEqual(["09:00", "Standup"]);
    expect(doc.blocks[2]).toMatchObject({ text: "[x]  Ship" });
  });
});
