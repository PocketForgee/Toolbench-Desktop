// Toast and confirm dialog: one of each for the whole app, driven from anywhere.
import { useEffect, useRef, useState } from "react";
import { create } from "zustand";
import { Icon } from "../design/Icon";
import type { IconName } from "../design/icons";
import { Button } from "./kit";
import { PC, useHeld } from "./motion";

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

/** What a toast's words say happened: it failed, it waits, it asks, it was called off, or it is done. */
export const toastIcon = (title: string): IconName =>
  /^(Can't|Couldn't|No |Not |Too )/.test(title)
    ? "alert"
    : title === "Still working"
      ? "clock"
      : title.endsWith("?")
        ? "flow"
        : title === "Cancelled"
          ? "x"
          : "check";

export function ToastHost() {
  const { toast: live, seq } = useFeedback();
  const shown = useRef(0);
  // Under the mouse it stays, so its button can be reached.
  const [over, setOver] = useState(false);
  useEffect(() => {
    if (!live || over) return;
    shown.current = seq;
    const h = setTimeout(
      () => shown.current === seq && useFeedback.setState({ toast: null }),
      live.action ? 6000 : 3000,
    );
    return () => clearTimeout(h);
  }, [live, seq, over]);
  const t = useHeld(!!live, live);
  const body = t && (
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
            setOver(false);
          }}
        >
          {t.action.label}
        </button>
      )}
    </>
  );
  return (
    <div
      className={"toast" + (live ? " show" : "")}
      role="status"
      aria-live="polite"
      onMouseEnter={PC ? () => setOver(true) : undefined}
      onMouseLeave={PC ? () => setOver(false) : undefined}
    >
      {PC && t ? (
        <div className="toast-in" key={seq}>
          <Icon name={toastIcon(t.title)} size={20} />
          {body}
        </div>
      ) : (
        body
      )}
    </div>
  );
}

export function ConfirmHost() {
  const ask = useFeedback((s) => s.ask);
  const shown = useHeld(!!ask, ask);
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
      {shown && (
        <>
          <h2 id="confirm-h">{shown.title}</h2>
          <p>{shown.text}</p>
          <div className="btns">
            <button ref={cancelRef} type="button" className="ink" onClick={() => done(false)}>
              Cancel
            </button>
            <Button variant={shown.danger ? "danger" : "primary"} onClick={() => done(true)}>
              {shown.ok}
            </Button>
          </div>
        </>
      )}
    </dialog>
  );
}
