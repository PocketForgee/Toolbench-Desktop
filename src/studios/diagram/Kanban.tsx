// Kanban Board: columns of cards; tap a card to edit it or move it between columns. Columns scroll sideways on a
// phone. Saved as you go.
import { useState } from "react";
import { ActionBar } from "../../shell/frame";
import { saveText, type AnyDef } from "../../templates/common";
import { confirmBox } from "../../ui/feedback";
import { Button } from "../../ui/kit";
import { DocBar, DocStudio, type EditorProps } from "../kit/DocStudio";
import { fileName } from "../kit/export";
import type { DocSpec } from "../kit/useDoc";
import * as K from "./kanbanModel";
import { PASTELS } from "./svg";

const SPEC: DocSpec<K.Board> = { tool: "kanban-board", schema: 1, blank: K.blankBoard, title: (b) => b.title };

function Editor({ api, close }: EditorProps<K.Board>) {
  const b = api.doc;
  const [open, setOpen] = useState<string | null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const add = (col: string) => {
    if (!draft[col]?.trim()) return;
    api.set(K.addCards(b, col, draft[col]!));
    setDraft({ ...draft, [col]: "" });
  };
  return (
    <>
      <main className="main screen" style={{ paddingBottom: 160 }}>
        <DocBar api={api} close={close} />
        <input
          className="field"
          aria-label="Board name"
          placeholder="Board name"
          value={b.title}
          onChange={(e) => api.set({ ...b, title: e.target.value }, "title")}
          style={{ fontWeight: 600, marginBottom: 12 }}
        />
        <div
          role="list"
          aria-label="Columns"
          style={{
            display: "flex",
            gap: 12,
            overflowX: "auto",
            scrollSnapType: "x mandatory",
            paddingBottom: 8,
            alignItems: "flex-start",
          }}
        >
          {b.cols.map((c, ci) => (
            <section
              key={c.id}
              role="listitem"
              aria-label={c.name}
              className="card"
              style={{ minWidth: 260, maxWidth: 300, flex: "0 0 80%", padding: 10, scrollSnapAlign: "start" }}
            >
              <div style={{ display: "flex", gap: 4, alignItems: "center", marginBottom: 8 }}>
                <input
                  className="field"
                  aria-label="Column name"
                  value={c.name}
                  style={{ fontWeight: 600, minHeight: 40, padding: "6px 10px" }}
                  onChange={(e) => api.set(K.renameCol(b, c.id, e.target.value), `c${c.id}`)}
                />
                <span className="num what" aria-label={`${c.cards.length} cards`}>
                  {c.cards.length}
                </span>
              </div>
              <ul className="list" style={{ display: "grid", gap: 8 }}>
                {c.cards.map((k, ri) => (
                  <li
                    key={k.id}
                    style={{
                      borderRadius: 10,
                      background: k.color != null ? PASTELS[k.color % PASTELS.length] : "var(--color-paper)",
                      border: "1px solid var(--color-line)",
                      padding: 8,
                    }}
                  >
                    {open === k.id ? (
                      <div style={{ display: "grid", gap: 6 }}>
                        <textarea
                          className="field"
                          aria-label="Card text"
                          value={k.text}
                          rows={3}
                          autoFocus
                          style={{ minHeight: 72 }}
                          onChange={(e) => api.set(K.editCard(b, k.id, { text: e.target.value }), `k${k.id}`)}
                        />
                        <div style={{ display: "flex", gap: 4 }} role="group" aria-label="Colour">
                          {PASTELS.map((p, i) => (
                            <button
                              key={p}
                              type="button"
                              aria-label={`Colour ${i + 1}`}
                              aria-pressed={k.color === i}
                              onClick={() => api.set(K.editCard(b, k.id, { color: k.color === i ? undefined : i }))}
                              style={{
                                width: 28,
                                height: 28,
                                borderRadius: 14,
                                background: p,
                                border: k.color === i ? "2px solid var(--color-ink)" : "1px solid var(--color-line)",
                              }}
                            />
                          ))}
                        </div>
                        <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                          <Button
                            aria-label="Move to the column on the left"
                            disabled={!ci}
                            onClick={() => api.set(K.moveCard(b, k.id, -1, 0))}
                          >
                            ←
                          </Button>
                          <Button
                            aria-label="Move up"
                            disabled={!ri}
                            onClick={() => api.set(K.moveCard(b, k.id, 0, -1))}
                          >
                            ↑
                          </Button>
                          <Button
                            aria-label="Move down"
                            disabled={ri === c.cards.length - 1}
                            onClick={() => api.set(K.moveCard(b, k.id, 0, 1))}
                          >
                            ↓
                          </Button>
                          <Button
                            aria-label="Move to the column on the right"
                            disabled={ci === b.cols.length - 1}
                            onClick={() => api.set(K.moveCard(b, k.id, 1, 0))}
                          >
                            →
                          </Button>
                          <Button aria-label="Delete card" onClick={() => api.set(K.removeCard(b, k.id))}>
                            ×
                          </Button>
                          <Button variant="primary" onClick={() => setOpen(null)}>
                            Done
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setOpen(k.id)}
                        style={{
                          display: "block",
                          width: "100%",
                          textAlign: "left",
                          minHeight: 32,
                          whiteSpace: "pre-wrap",
                          wordBreak: "break-word",
                        }}
                      >
                        {k.text || "(empty)"}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
              <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
                <input
                  className="field"
                  aria-label={`Add a card to ${c.name}`}
                  placeholder="Add a card"
                  value={draft[c.id] ?? ""}
                  style={{ minHeight: 40, padding: "6px 10px" }}
                  onChange={(e) => setDraft({ ...draft, [c.id]: e.target.value })}
                  onKeyDown={(e) => e.key === "Enter" && add(c.id)}
                />
                <Button aria-label={`Add to ${c.name}`} onClick={() => add(c.id)}>
                  +
                </Button>
              </div>
              <div style={{ display: "flex", gap: 4, marginTop: 8, justifyContent: "flex-end" }}>
                <Button
                  aria-label={`Move ${c.name} left`}
                  disabled={!ci}
                  onClick={() => api.set(K.moveCol(b, c.id, -1))}
                >
                  ‹
                </Button>
                <Button
                  aria-label={`Move ${c.name} right`}
                  disabled={ci === b.cols.length - 1}
                  onClick={() => api.set(K.moveCol(b, c.id, 1))}
                >
                  ›
                </Button>
                <Button
                  aria-label={`Delete column ${c.name}`}
                  onClick={async () => {
                    if (
                      !c.cards.length ||
                      (await confirmBox(
                        `Delete “${c.name}”?`,
                        `Its ${c.cards.length} cards go too. Undo brings them back.`,
                        "Delete",
                      ))
                    )
                      api.set(K.removeCol(b, c.id));
                  }}
                >
                  ×
                </Button>
              </div>
            </section>
          ))}
          <Button onClick={() => api.set(K.addCol(b, "New column"))}>Add column</Button>
        </div>
      </main>
      <ActionBar>
        <Button
          variant="primary"
          grow
          onClick={() => void saveText(`${fileName(b.title, "board")}.md`, K.toMarkdown(b), "text/markdown")}
        >
          Save as Markdown
        </Button>
      </ActionBar>
    </>
  );
}

export default function Kanban({ def }: { def: AnyDef }) {
  return <DocStudio def={def} spec={SPEC} Editor={Editor} noun="board" />;
}
