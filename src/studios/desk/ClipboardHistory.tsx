// Clipboard History: while recording is on, every text copied anywhere in Windows is listed here
// (desktop.rs polls the clipboard's change counter). Kept in memory only, gone when the app closes.
import { invoke } from "@tauri-apps/api/core";
import { useEffect, useState } from "react";
import { needsApp } from "../../core/jobs";
import { About, copyText, errorText, type AnyDef } from "../../templates/common";
import { Button, Card, Empty, Section } from "../../ui/kit";

type State = { on: boolean; items: string[] };
const SHOW = 400;

export default function ClipboardHistory({ def }: { def: AnyDef }) {
  const [st, setSt] = useState<State>({ on: false, items: [] });
  const [q, setQ] = useState("");
  const [err, setErr] = useState<string | null>(null);

  const call = async (cmd: string, args?: Record<string, unknown>) => {
    try {
      needsApp();
      if (cmd !== "clip_state") await invoke(cmd, args);
      setSt(await invoke<State>("clip_state", cmd === "clip_state" ? args : {}));
    } catch (e) {
      setErr(errorText(e));
    }
  };
  useEffect(() => {
    if (!("__TAURI_INTERNALS__" in window)) return;
    void invoke<State>("clip_state", {}).then(setSt, (e) => setErr(errorText(e)));
    const t = setInterval(() => void invoke<State>("clip_state", {}).then(setSt, () => undefined), 1000);
    return () => clearInterval(t);
  }, []);

  const needle = q.trim().toLowerCase();
  const shown = st.items
    .map((text, i) => ({ text, i }))
    .filter((x) => !needle || x.text.toLowerCase().includes(needle));

  return (
    <main className="main screen" style={{ paddingBottom: 120 }}>
      <About def={def} />
      <Card>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <Button variant="primary" onClick={() => void call("clip_state", { on: !st.on })}>
            {st.on ? "Stop recording" : "Start recording"}
          </Button>
          {st.items.length > 0 && <Button onClick={() => void call("clip_remove", { index: null })}>Clear all</Button>}
        </div>
        <p className="what" style={{ margin: "8px 0 0" }} aria-live="polite">
          {st.on
            ? "Recording: text you copy in any app is added here, newest first, while Toolbench is open."
            : "Off. Turn it on to keep a list of the text you copy."}{" "}
          The list stays in memory only and is gone when the app closes. Text that password managers mark as private is
          skipped, and so are passwords copied from this app's vault.
        </p>
        {err && (
          <p className="err-inline" role="alert">
            {err}
          </p>
        )}
      </Card>
      <Section title={`Copied (${st.items.length})`}>
        {st.items.length > 0 && (
          <input
            className="field"
            type="search"
            aria-label="Search copied text"
            placeholder="Search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            style={{ marginBottom: 8 }}
          />
        )}
        {shown.length === 0 ? (
          <Empty title={st.items.length ? "Nothing matches" : "Nothing copied yet"} />
        ) : (
          shown.slice(0, SHOW).map(({ text, i }) => (
            <div key={i + text.slice(0, 40)} className="card" style={{ marginBottom: 8, padding: 12 }}>
              <p
                style={{
                  margin: 0,
                  whiteSpace: "pre-wrap",
                  overflowWrap: "anywhere",
                  maxHeight: 120,
                  overflow: "hidden",
                }}
              >
                {text.length > 600 ? text.slice(0, 600) + "…" : text}
              </p>
              <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
                <Button onClick={() => void copyText(text)}>Copy</Button>
                <Button onClick={() => void call("clip_remove", { index: i })}>Remove</Button>
                <span className="what" style={{ alignSelf: "center" }}>
                  {text.length.toLocaleString()} characters
                </span>
              </div>
            </div>
          ))
        )}
      </Section>
    </main>
  );
}
