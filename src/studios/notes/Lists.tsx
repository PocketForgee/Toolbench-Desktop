// To-Do List and Checklist Maker: lists of items to tick, saved as you go. The to-do list adds due dates and a
// filter; the checklist adds starter lists, sections, "untick all" for reuse and a printable PDF.
import { useState } from "react";
import { ActionBar } from "../../shell/frame";
import { errorText, saveText, type AnyDef } from "../../templates/common";
import { toast } from "../../ui/feedback";
import { Button, Card, Empty, Segmented } from "../../ui/kit";
import { DocBar, DocStudio, type EditorProps } from "../kit/DocStudio";
import { fileName, savePdf } from "../kit/export";
import { isoDay } from "../kit/log";
import type { DocSpec } from "../kit/useDoc";
import * as L from "./list";

const todoSpec: DocSpec<L.ItemList> = {
  tool: "to-do-list",
  schema: 1,
  blank: () => ({ title: "", items: [] }),
  title: (d) => d.title,
};
const checkSpec: DocSpec<L.ItemList> = { ...todoSpec, tool: "checklist-maker" };

type Filter = "all" | "open" | "done";

function makeEditor(kind: "todo" | "check") {
  return function Editor({ api, close }: EditorProps<L.ItemList>) {
    const d = api.doc;
    const [text, setText] = useState("");
    const [filter, setFilter] = useState<Filter>("all");
    const [busy, setBusy] = useState(false);
    const [today] = useState(() => isoDay());
    const p = L.progress(d);
    const shown = d.items.filter((i) => i.head || filter === "all" || (filter === "done") === i.done);
    const add = () => {
      if (!text.trim()) return;
      api.set(L.addLines(d, text));
      setText("");
    };
    const pdf = async () => {
      setBusy(true);
      try {
        await savePdf(L.toPdf(d, fileName(d.title, "checklist")));
      } catch (e) {
        toast("Couldn't make the PDF", errorText(e));
      } finally {
        setBusy(false);
      }
    };
    return (
      <>
        <main className="main screen" style={{ paddingBottom: 160 }}>
          <DocBar api={api} close={close} />
          <input
            className="field"
            aria-label="List name"
            placeholder={kind === "todo" ? "List name, like Work or Shopping" : "Checklist name"}
            value={d.title}
            onChange={(e) => api.set({ ...d, title: e.target.value }, "title")}
            style={{ fontWeight: 600, marginBottom: 8 }}
          />
          {kind === "check" && !d.items.length && (
            <Card>
              <div className="opt">
                <div className="opt-h">
                  <span>Start from a list</span>
                </div>
                <div className="chips">
                  {Object.keys(L.TEMPLATES).map((t) => (
                    <button
                      key={t}
                      type="button"
                      className="chip"
                      onClick={() => api.set(L.addLines({ title: d.title || t, items: [] }, L.TEMPLATES[t]!))}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>
            </Card>
          )}
          <div style={{ display: "flex", gap: 8, margin: "8px 0" }}>
            <textarea
              className="field"
              aria-label="New items"
              placeholder={kind === "todo" ? "Add a task" : "Add items, one a line. End a line with : for a section."}
              rows={1}
              style={{ minHeight: 48 }}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  add();
                }
              }}
            />
            <Button onClick={add} disabled={!text.trim()}>
              Add
            </Button>
          </div>
          {d.items.length > 0 && (
            <div style={{ display: "flex", alignItems: "center", gap: 12, margin: "8px 0" }}>
              <span className="what num" style={{ flex: 1 }}>
                {p.done} of {p.all} done
              </span>
              {kind === "todo" && (
                <Segmented<Filter>
                  label="Show"
                  value={filter}
                  choices={[
                    ["all", "All"],
                    ["open", "To do"],
                    ["done", "Done"],
                  ]}
                  onChange={setFilter}
                />
              )}
            </div>
          )}
          {!d.items.length && kind === "todo" && <Empty title="Nothing to do yet">Add a task above.</Empty>}
          <ul className="list" aria-label="Items">
            {shown.map((i) =>
              i.head ? (
                <li key={i.id} style={{ display: "flex", alignItems: "center", gap: 4, paddingTop: 12 }}>
                  <input
                    className="field"
                    aria-label="Section name"
                    value={i.text}
                    style={{ fontWeight: 600, border: 0, background: "none", flex: 1 }}
                    onChange={(e) => api.set(L.edit(d, i.id, { text: e.target.value }), `t${i.id}`)}
                  />
                  <Button aria-label={`Delete section ${i.text}`} onClick={() => api.set(L.remove(d, i.id))}>
                    ×
                  </Button>
                </li>
              ) : (
                <li key={i.id} style={{ display: "flex", alignItems: "center", gap: 4 }}>
                  <input
                    type="checkbox"
                    checked={i.done}
                    aria-label={`Done: ${i.text}`}
                    style={{ width: 24, height: 24, margin: 10, flex: "none" }}
                    onChange={() => api.set(L.toggle(d, i.id))}
                  />
                  <input
                    className="field"
                    aria-label="Item"
                    value={i.text}
                    style={{
                      border: 0,
                      background: "none",
                      flex: 1,
                      textDecoration: i.done ? "line-through" : undefined,
                      color: i.done ? "var(--color-ink3)" : undefined,
                    }}
                    onChange={(e) => api.set(L.edit(d, i.id, { text: e.target.value }), `t${i.id}`)}
                  />
                  {kind === "todo" && (
                    <input
                      type="date"
                      className="field num"
                      aria-label={`Due date for ${i.text}`}
                      value={i.due ?? ""}
                      style={{
                        width: 150,
                        flex: "none",
                        color: !i.done && i.due && i.due < today ? "var(--color-bad)" : undefined,
                      }}
                      onChange={(e) => api.set(L.edit(d, i.id, { due: e.target.value || undefined }))}
                    />
                  )}
                  <Button aria-label={`Move ${i.text} up`} onClick={() => api.set(L.move(d, i.id, -1))}>
                    ↑
                  </Button>
                  <Button aria-label={`Delete ${i.text}`} onClick={() => api.set(L.remove(d, i.id))}>
                    ×
                  </Button>
                </li>
              ),
            )}
          </ul>
        </main>
        <ActionBar>
          {kind === "todo" ? (
            <Button disabled={!p.done} onClick={() => api.set(L.clearDone(d))}>
              Clear done
            </Button>
          ) : (
            <Button disabled={!p.done} onClick={() => api.set(L.untickAll(d))}>
              Untick all
            </Button>
          )}
          <Button onClick={() => void saveText(`${fileName(d.title, "list")}.txt`, L.toText(d), "text/plain")}>
            Save text
          </Button>
          {kind === "check" && (
            <Button variant="primary" grow disabled={busy || !d.items.length} onClick={() => void pdf()}>
              {busy ? "Making PDF…" : "Save PDF"}
            </Button>
          )}
        </ActionBar>
      </>
    );
  };
}

const TodoEditor = makeEditor("todo");
const CheckEditor = makeEditor("check");

export default function Lists({ def }: { def: AnyDef }) {
  return def.id === "checklist-maker" ? (
    <DocStudio def={def} spec={checkSpec} Editor={CheckEditor} noun="checklist" />
  ) : (
    <DocStudio def={def} spec={todoSpec} Editor={TodoEditor} noun="list" />
  );
}
