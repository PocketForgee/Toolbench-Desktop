// Toast and confirm dialog: one of each for the whole app, driven from anywhere.
import { useEffect, useRef } from "react";
import { create } from "zustand";
import { Button } from "./kit";

interface Toast {
  title: string;
  sub?: string;
  action?: { label: string; run(): void };
}
interface Ask {
  title: string;
  text: string;
  ok: string;
  danger: boolean;
  resolve(v: boolean): void;
}

const useFeedback = create<{ toast: Toast | null; seq: number; ask: Ask | null }>(() => ({
  toast: null,
  seq: 0,
  ask: null,
}));

export function toast(title: string, sub?: string, action?: Toast["action"]) {
  useFeedback.setState((s) => ({ toast: { title, sub, action }, seq: s.seq + 1 }));
}

/** Resolves true only when the user picks the confirming action. */
export function confirmBox(title: string, text: string, ok: string, danger = true) {
  return new Promise<boolean>((resolve) => useFeedback.setState({ ask: { title, text, ok, danger, resolve } }));
}

export function ToastHost() {
  const { toast: t, seq } = useFeedback();
  const shown = useRef(0);
  useEffect(() => {
    if (!t) return;
    shown.current = seq;
    const h = setTimeout(() => shown.current === seq && useFeedback.setState({ toast: null }), t.action ? 6000 : 3000);
    return () => clearTimeout(h);
  }, [t, seq]);
  return (
    <div className={"toast" + (t ? " show" : "")} role="status" aria-live="polite">
      {t && (
        <>
          <b>{t.title}</b>
          {t.sub && <span>{t.sub}</span>}
          {t.action && (
            <button
              type="button"
              className="toast-act"
              onClick={() => {
                t.action!.run();
                useFeedback.setState({ toast: null });
              }}
            >
              {t.action.label}
            </button>
          )}
        </>
      )}
    </div>
  );
}

export function ConfirmHost() {
  const ask = useFeedback((s) => s.ask);
  const ref = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (ask && !d.open) {
      d.showModal?.();
      cancelRef.current?.focus();
    }
    if (!ask && d.open) d.close();
  }, [ask]);
  const done = (v: boolean) => {
    ask?.resolve(v);
    useFeedback.setState({ ask: null });
  };
  return (
    <dialog ref={ref} className="confirm" aria-labelledby="confirm-h" onClose={() => ask && done(false)}>
      {ask && (
        <>
          <h2 id="confirm-h">{ask.title}</h2>
          <p>{ask.text}</p>
          <div className="btns">
            <button ref={cancelRef} type="button" className="ink" onClick={() => done(false)}>
              Cancel
            </button>
            <Button variant={ask.danger ? "danger" : "primary"} onClick={() => done(true)}>
              {ask.ok}
            </Button>
          </div>
        </>
      )}
    </dialog>
  );
}
