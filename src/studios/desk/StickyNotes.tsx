// Sticky Notes: notes saved on this device; any note can pop out into its own small always-on-top window
// (desktop.rs sticky_open). Both views write the same record, so the list reloads when it gets focus back.
import { invoke } from "@tauri-apps/api/core";
import { useCallback, useEffect, useRef, useState } from "react";
import { db, type Rec } from "../../core/db";
import { needsApp } from "../../core/jobs";
import { About, errorText, type AnyDef } from "../../templates/common";
import { confirmBox } from "../../ui/feedback";
import { Button, Empty } from "../../ui/kit";

const TOOL = "sticky-notes";
const COLORS = ["amber", "rose", "sage", "blue", "lavender", "peach"] as const;
type Note = { id: number; at: number; text: string; color: string };

const toNote = (r: Rec): Note => {
  try {
    const d = JSON.parse(r.data) as { text?: string; color?: string };
    return { id: r.id, at: r.at, text: d.text ?? "", color: d.color ?? "amber" };
  } catch {
    return { id: r.id, at: r.at, text: "", color: "amber" };
  }
};
const load = async () => (await db.recList(TOOL, 0, Number.MAX_SAFE_INTEGER)).map(toNote);
const put = (n: Note) => db.recPut(TOOL, n.id, n.at, JSON.stringify({ text: n.text, color: n.color }));
const bg = (c: string) => `var(--color-p-${c})`;

/** Saves 400 ms after the last keystroke, and on leaving. */
function useSaver() {
  const t = useRef<ReturnType<typeof setTimeout>>(undefined);
  const pending = useRef<Note | null>(null);
  const flush = useCallback(() => {
    clearTimeout(t.current);
    if (pending.current) void put(pending.current);
    pending.current = null;
  }, []);
  useEffect(() => flush, [flush]);
  return (n: Note) => {
    pending.current = n;
    clearTimeout(t.current);
    t.current = setTimeout(flush, 400);
  };
}

export default function StickyNotes({ def }: { def: AnyDef }) {
  const [notes, setNotes] = useState<Note[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const save = useSaver();

  const reload = useCallback(() => void load().then(setNotes, (e) => setErr(errorText(e))), []);
  useEffect(() => {
    reload();
    addEventListener("focus", reload);
    return () => removeEventListener("focus", reload);
  }, [reload]);

  const add = async () => {
    const n: Note = { id: 0, at: Date.now(), text: "", color: COLORS[notes.length % COLORS.length] ?? "amber" };
    n.id = await db.recPut(TOOL, null, n.at, JSON.stringify({ text: "", color: n.color }));
    setNotes([...notes, n]);
  };
  const edit = (n: Note) => {
    setNotes((all) => all.map((x) => (x.id === n.id ? n : x)));
    save(n);
  };
  const remove = async (n: Note) => {
    if (n.text.trim() && !(await confirmBox("Delete this note?", n.text.slice(0, 120), "Delete"))) return;
    await db.recDelete(n.id);
    void invoke("sticky_close", { id: n.id }).catch(() => {});
    setNotes((all) => all.filter((x) => x.id !== n.id));
  };
  const popOut = async (n: Note) => {
    try {
      needsApp();
      await put(n);
      await invoke("sticky_open", { id: n.id, title: (n.text.split("\n")[0] ?? "").slice(0, 40) });
    } catch (e) {
      setErr(errorText(e));
    }
  };

  return (
    <main className="main screen" style={{ paddingBottom: 120 }}>
      <About def={def} />
      <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
        <Button variant="primary" icon="plus" onClick={() => void add()}>
          New note
        </Button>
      </div>
      {err && (
        <p className="err-inline" role="alert">
          {err}
        </p>
      )}
      {notes.length === 0 ? (
        <Empty title="No notes yet">Add one, then pop it out to keep it on top of other windows.</Empty>
      ) : (
        <div style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))" }}>
          {notes.map((n) => (
            <div key={n.id} style={{ background: bg(n.color), borderRadius: 12, padding: 10 }}>
              <textarea
                className="field"
                aria-label="Note"
                rows={6}
                value={n.text}
                placeholder="Write something"
                onChange={(e) => edit({ ...n, text: e.target.value })}
                style={{ background: "transparent", border: "none", width: "100%", resize: "vertical" }}
              />
              <div style={{ display: "flex", gap: 4, flexWrap: "wrap", alignItems: "center" }}>
                {COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`Colour ${c}`}
                    aria-pressed={n.color === c}
                    onClick={() => edit({ ...n, color: c })}
                    style={{
                      width: 22,
                      height: 22,
                      borderRadius: 11,
                      background: bg(c),
                      border: n.color === c ? "2px solid var(--color-ink)" : "1px solid var(--color-line)",
                    }}
                  />
                ))}
              </div>
              <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
                <Button onClick={() => void popOut(n)}>Pop out</Button>
                <Button onClick={() => void remove(n)}>Delete</Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </main>
  );
}

/** The whole page of a popped-out note window (main.tsx renders it when `__STICKY__` is set). */
export function StickyWindow({ id }: { id: number }) {
  const [note, setNote] = useState<Note | null>(null);
  const save = useSaver();
  useEffect(() => {
    const get = () => void load().then((all) => setNote(all.find((n) => n.id === id) ?? null));
    get();
    addEventListener("focus", get);
    return () => removeEventListener("focus", get);
  }, [id]);
  if (!note) return <p style={{ padding: 16 }}>This note was deleted.</p>;
  return (
    <textarea
      aria-label="Note"
      autoFocus
      value={note.text}
      onChange={(e) => {
        const n = { ...note, text: e.target.value };
        setNote(n);
        save(n);
      }}
      style={{
        position: "fixed",
        inset: 0,
        width: "100%",
        height: "100%",
        padding: 14,
        border: "none",
        outline: "none",
        resize: "none",
        background: bg(note.color),
        color: "var(--color-ink)",
        font: "16px/1.45 var(--font-sans)",
      }}
    />
  );
}
