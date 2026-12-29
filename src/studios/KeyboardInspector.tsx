// Keyboard Inspector: every field of the last key event, plus what soft keyboards send as input events.
import { useEffect, useRef, useState } from "react";
import { About, copyText, type AnyDef } from "../templates/common";
import { Card, Section } from "../ui/kit";

type Row = [label: string, value: string];
type Seen = { kind: string; rows: Row[]; at: number };

const MOD: [keyof KeyboardEvent, string][] = [
  ["ctrlKey", "Ctrl"],
  ["shiftKey", "Shift"],
  ["altKey", "Alt"],
  ["metaKey", "Meta"],
];
const WHERE = ["Standard", "Left", "Right", "Numpad"];

function keyRows(e: KeyboardEvent): Row[] {
  const mods = MOD.filter(([k]) => e[k]).map(([, n]) => n);
  return [
    ["key", JSON.stringify(e.key)],
    ["code", JSON.stringify(e.code)],
    ["keyCode / which", `${e.keyCode} / ${e.which}`],
    ["location", `${e.location} (${WHERE[e.location] ?? "?"})`],
    ["Modifiers", mods.join(" + ") || "none"],
    ["repeat", String(e.repeat)],
    ["isComposing", String(e.isComposing)],
    ["Shortcut", [...mods, e.key.length === 1 ? e.key.toUpperCase() : e.key].join("+")],
  ];
}

export default function KeyboardInspector({ def }: { def: AnyDef }) {
  const [last, setLast] = useState<Seen | null>(null);
  const [log, setLog] = useState<Seen[]>([]);
  const box = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const note = (s: Seen) => {
      setLast(s);
      setLog((l) => [s, ...l].slice(0, 30));
    };
    const onKey = (e: KeyboardEvent) => {
      // Keep the page's own shortcuts from firing while inspecting, except Tab so focus can leave.
      if (e.key !== "Tab" && document.activeElement === box.current) e.preventDefault();
      note({ kind: e.type, rows: keyRows(e), at: e.timeStamp });
    };
    const onInput = (e: Event) => {
      const i = e as InputEvent;
      note({
        kind: "beforeinput",
        rows: [
          ["inputType", i.inputType],
          ["data", JSON.stringify(i.data)],
        ],
        at: e.timeStamp,
      });
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKey);
    const el = box.current;
    el?.addEventListener("beforeinput", onInput);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKey);
      el?.removeEventListener("beforeinput", onInput);
    };
  }, []);

  return (
    <main className="main screen" style={{ paddingBottom: 120 }}>
      <About def={def} />
      <textarea
        ref={box}
        className="field"
        aria-label="Press keys here"
        placeholder="Tap here, then press keys"
        rows={2}
        autoFocus
        onChange={(e) => {
          e.currentTarget.value = "";
        }}
      />
      <div className="ws-side">
        <Section title={last ? last.kind : "Last key"}>
          {last ? (
            <div className="stats" role="status" aria-live="polite">
              {last.rows.map(([k, v]) => (
                <button type="button" key={k} onClick={() => copyText(v)} aria-label={`${k}: ${v}. Tap to copy`}>
                  <b>{v}</b>
                  <span>{k}</span>
                </button>
              ))}
            </div>
          ) : (
            <Card>
              <p style={{ color: "var(--ink2)", margin: 0 }}>
                Nothing yet. Phone keyboards often report key "Unidentified" (229); the input event that follows says
                what was typed.
              </p>
            </Card>
          )}
        </Section>
        {log.length > 1 && (
          <Section title="Recent">
            <Card>
              <div className="out mono" style={{ fontSize: 13, lineHeight: "20px" }}>
                {log
                  .map(
                    (s) =>
                      `${s.kind.padEnd(11)} ${s.rows
                        .slice(0, 2)
                        .map((r) => r[1])
                        .join("  ")}`,
                  )
                  .join("\n")}
              </div>
            </Card>
          </Section>
        )}
      </div>
    </main>
  );
}
