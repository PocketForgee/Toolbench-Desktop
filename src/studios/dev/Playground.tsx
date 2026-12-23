// HTML / CSS / JS, CSS and JavaScript playgrounds: edit, run in a sealed frame (no network, no access to the app),
// see console output, and save as one .html file. Each saved playground is a document in Your files.
import { useEffect, useRef, useState } from "react";
import { ActionBar } from "../../shell/frame";
import { errorText, saveText, type AnyDef } from "../../templates/common";
import { Button, Segmented } from "../../ui/kit";
import { DocBar, DocStudio, type EditorProps } from "../kit/DocStudio";
import { fileName } from "../kit/export";
import type { DocSpec } from "../kit/useDoc";
import { buildPage, pageSrc, readMessage, type Code, type LogLine } from "./page";

type Doc = Code & { title: string };
type Mode = "all" | "css" | "js";
type Pane = "html" | "css" | "js";

const STARTERS: Record<Mode, Doc> = {
  all: {
    title: "",
    html: '<h1>Hello</h1>\n<button id="b">Click me</button>\n<p id="out"></p>',
    css: "body { font-family: system-ui, sans-serif; padding: 16px; }\nbutton { padding: 8px 16px; border-radius: 8px; }",
    js: 'let n = 0;\ndocument.getElementById("b").onclick = () => {\n  n++;\n  document.getElementById("out").textContent = `Clicked ${n} times`;\n  console.log("click", n);\n};',
  },
  css: {
    title: "",
    html: '<div class="card">\n  <h2>Card title</h2>\n  <p>Some text in a card.</p>\n  <a class="btn" href="#">Action</a>\n</div>',
    css: "body { font-family: system-ui, sans-serif; display: grid; place-items: center; min-height: 90vh; background: #f7f2e8; }\n.card { background: white; padding: 24px; border-radius: 16px; box-shadow: 0 8px 24px rgb(0 0 0 / 0.08); max-width: 320px; }\n.btn { display: inline-block; padding: 8px 16px; border-radius: 8px; background: #4a6f96; color: white; text-decoration: none; }",
    js: "",
  },
  js: {
    title: "",
    html: "",
    css: "",
    js: "// console.log shows below. Try changing this.\nconst words = ['apple', 'banana', 'cherry'];\nconsole.log(words.map((w) => w.toUpperCase()));\nconsole.log('Total letters:', words.join('').length);",
  },
};

const specFor = (tool: string, mode: Mode): DocSpec<Doc> => ({
  tool,
  schema: 1,
  blank: () => ({ ...STARTERS[mode] }),
  title: (d) => d.title,
});

const PANES: Record<Mode, Pane[]> = { all: ["html", "css", "js"], css: ["html", "css"], js: ["js"] };

function makeEditor(mode: Mode) {
  return function Editor({ api, close }: EditorProps<Doc>) {
    const d = api.doc;
    const [pane, setPane] = useState<Pane>(PANES[mode][mode === "css" ? 1 : 0]!);
    const [frame, setFrame] = useState<{ src?: string; srcDoc?: string; n: number } | null>(null);
    const [logs, setLogs] = useState<LogLine[]>([]);
    const [err, setErr] = useState<string | null>(null);
    const [auto, setAuto] = useState(true);
    const ref = useRef<HTMLIFrameElement>(null);

    const run = (code: Code) => {
      setLogs([]);
      pageSrc(buildPage(code)).then(
        (s) => setFrame((f) => ({ ...s, n: (f?.n ?? 0) + 1 })),
        (e: unknown) => setErr(errorText(e)),
      );
    };
    // Run once on open, then after a pause in typing when Auto is on.
    const code = { html: d.html, css: d.css, js: d.js };
    const key = JSON.stringify(code);
    const first = useRef(true);
    useEffect(() => {
      if (!auto && !first.current) return;
      first.current = false;
      const t = setTimeout(() => run(JSON.parse(key) as Code), 600);
      return () => clearTimeout(t);
    }, [key, auto]);

    useEffect(() => {
      const on = (e: MessageEvent) => {
        if (e.source !== ref.current?.contentWindow) return;
        const m = readMessage(e.data);
        if (m) setLogs((l) => [...l.slice(-199), m]);
      };
      window.addEventListener("message", on);
      return () => window.removeEventListener("message", on);
    }, []);

    return (
      <>
        <main className="main screen" style={{ paddingBottom: 160 }}>
          <DocBar api={api} close={close} />
          <input
            className="field"
            aria-label="Name"
            placeholder="Name"
            value={d.title}
            onChange={(e) => api.set({ ...d, title: e.target.value }, "title")}
            style={{ fontWeight: 600, marginBottom: 8 }}
          />
          {PANES[mode].length > 1 && (
            <Segmented<Pane>
              label="Edit"
              value={pane}
              choices={PANES[mode].map((p) => [p, p.toUpperCase()] as [Pane, string])}
              onChange={setPane}
            />
          )}
          <textarea
            className="field mono"
            aria-label={`${pane.toUpperCase()} code`}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            rows={mode === "js" ? 14 : 10}
            value={d[pane]}
            onChange={(e) => api.set({ ...d, [pane]: e.target.value }, pane)}
            onKeyDown={(e) => {
              if (e.key === "Tab" && !e.shiftKey) {
                e.preventDefault();
                const el = e.currentTarget;
                const [a, b] = [el.selectionStart, el.selectionEnd];
                api.set({ ...d, [pane]: `${d[pane].slice(0, a)}  ${d[pane].slice(b)}` }, pane);
                requestAnimationFrame(() => el.setSelectionRange(a + 2, a + 2));
              }
            }}
            style={{ marginTop: 8, fontSize: 14, whiteSpace: "pre", overflowWrap: "normal", overflowX: "auto" }}
          />
          {err && (
            <p className="err-inline" role="alert">
              {err}
            </p>
          )}
          <div className="ws-side ws-even">
            {frame && (
              <iframe
                key={frame.n}
                ref={ref}
                title="Result"
                sandbox="allow-scripts allow-modals"
                src={frame.src}
                srcDoc={frame.srcDoc}
                style={{
                  width: "100%",
                  height: mode === "js" ? 0 : "40vh",
                  border: mode === "js" ? 0 : "1px solid var(--color-line)",
                  borderRadius: 12,
                  background: "#fff",
                  marginTop: 8,
                }}
              />
            )}
            <section aria-label="Console" style={{ marginTop: 8 }}>
              <div className="opt-h">
                <span>Console</span>
                <button type="button" className="chip" onClick={() => setLogs([])} disabled={!logs.length}>
                  Clear
                </button>
              </div>
              <pre
                className="mono card"
                role="log"
                style={{ padding: 12, minHeight: 64, maxHeight: "30vh", overflow: "auto", margin: 0, fontSize: 13 }}
              >
                {logs.length
                  ? logs.map((l, i) => (
                      <div
                        key={i}
                        style={{ color: l.t === "error" ? "var(--color-bad)" : l.t === "warn" ? "#9a6700" : undefined }}
                      >
                        {l.text}
                      </div>
                    ))
                  : "Nothing logged yet."}
              </pre>
            </section>
          </div>
        </main>
        <ActionBar>
          <Button aria-pressed={auto} onClick={() => setAuto(!auto)}>
            {auto ? "Auto: on" : "Auto: off"}
          </Button>
          <Button
            onClick={() => void saveText(`${fileName(d.title, "playground")}.html`, buildPage(code), "text/html")}
          >
            Save .html
          </Button>
          <Button variant="primary" grow onClick={() => run(code)}>
            Run
          </Button>
        </ActionBar>
      </>
    );
  };
}

const EDITORS = { all: makeEditor("all"), css: makeEditor("css"), js: makeEditor("js") };

export default function Playground({ def }: { def: AnyDef }) {
  const mode: Mode = def.id === "css-playground" ? "css" : def.id === "javascript-playground" ? "js" : "all";
  return <DocStudio def={def} spec={specFor(def.id, mode)} Editor={EDITORS[mode]} noun="playground" />;
}
