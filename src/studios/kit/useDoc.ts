// The studio document hook: load from SQLite, edit with undo/redo, and save 400 ms after the last edit,
// at once when the app goes to the background (Android onPause hides the WebView), and on leaving the screen.
import { useCallback, useEffect, useRef, useState } from "react";
import { db } from "../../core/db";
import { History } from "./history";

export interface DocSpec<T> {
  tool: string;
  /** The current shape's version; older documents go through `migrate`. */
  schema: number;
  blank(): T;
  title(doc: T): string;
  /** Brings a stored document of `from` schema up to `schema`. */
  migrate?(old: unknown, from: number): T;
}

export type SaveState = "loading" | "saved" | "saving" | "error";

const SAVE_MS = 400;

/** New document ids: time-sortable, unique on one device. */
export const newDocId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

type View<T> = { id: string; doc: T; canUndo: boolean; canRedo: boolean };

export function useDoc<T>(spec: DocSpec<T>, id: string) {
  const hist = useRef<History<T> | null>(null);
  const [view, setView] = useState<View<T> | null>(null);
  const [state, setState] = useState<SaveState>("loading");
  const [error, setError] = useState<string | null>(null);
  const dirty = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const specRef = useRef(spec);
  useEffect(() => {
    specRef.current = spec;
  });

  const show = useCallback(() => {
    const h = hist.current;
    if (h) setView({ id, doc: h.now, canUndo: h.canUndo, canRedo: h.canRedo });
  }, [id]);

  const flush = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const h = hist.current;
    if (!h || !dirty.current) return;
    dirty.current = false;
    setState("saving");
    const s = specRef.current;
    try {
      await db.docPut(id, s.tool, s.title(h.now).trim() || "Untitled", JSON.stringify(h.now), s.schema);
      setState(dirty.current ? "saving" : "saved");
      setError(null);
    } catch (e) {
      // Keep it dirty so the next edit or the background flush tries again.
      dirty.current = true;
      setState("error");
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [id]);

  useEffect(() => {
    let live = true;
    hist.current = null;
    db.docGet(id).then(
      (d) => {
        if (!live) return;
        const s = specRef.current;
        let value: T;
        if (!d) value = s.blank();
        else {
          const raw: unknown = JSON.parse(d.body);
          value = d.schema === s.schema || !s.migrate ? (raw as T) : s.migrate(raw, d.schema);
        }
        hist.current = new History(value);
        // A new document is first written on its first edit, so opening New and leaving makes no empty file.
        dirty.current = false;
        setState("saved");
        show();
      },
      (e: unknown) => {
        if (!live) return;
        setState("error");
        setError(e instanceof Error ? e.message : String(e));
      },
    );
    return () => {
      live = false;
    };
  }, [id, show]);

  useEffect(() => {
    const hide = () => {
      if (document.visibilityState === "hidden") void flush();
    };
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", hide);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", hide);
      void flush();
    };
  }, [flush]);

  const schedule = () => {
    dirty.current = true;
    setState("saving");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), SAVE_MS);
    show();
  };

  const v = view?.id === id ? view : null;
  return {
    doc: v?.doc ?? null,
    state: v ? state : "loading",
    error,
    /** Replace the document; edits sharing `key` merge into one undo step. */
    set(next: T | ((cur: T) => T), key?: string) {
      const h = hist.current;
      if (!h) return;
      h.push(typeof next === "function" ? (next as (c: T) => T)(h.now) : next, key ?? null);
      schedule();
    },
    undo() {
      if (hist.current?.undo()) schedule();
    },
    redo() {
      if (hist.current?.redo()) schedule();
    },
    canUndo: !!v?.canUndo,
    canRedo: !!v?.canRedo,
    flush,
  };
}
