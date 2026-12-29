// WebSocket Client: connect, send, and a log of both directions. Connects only on a tap.
import { useEffect, useRef, useState } from "react";
import { ActionBar } from "../shell/frame";
import { About, copyText, type AnyDef } from "../templates/common";
import { Button, Card, Section } from "../ui/kit";

type Line = { dir: "in" | "out" | "note"; text: string; t: number };
type State = "closed" | "connecting" | "open";

export function checkWsUrl(s: string): string | null {
  try {
    const u = new URL(s.trim());
    return u.protocol === "ws:" || u.protocol === "wss:" ? null : "Use a ws:// or wss:// address.";
  } catch {
    return "Type an address like wss://echo.websocket.org";
  }
}

const time = (t: number) => new Date(t).toTimeString().slice(0, 8);

export default function WebSocketClient({ def }: { def: AnyDef }) {
  const [url, setUrl] = useState("wss://echo.websocket.org");
  const [msg, setMsg] = useState("");
  const [state, setState] = useState<State>("closed");
  const [log, setLog] = useState<Line[]>([]);
  const ws = useRef<WebSocket | null>(null);
  const add = (dir: Line["dir"], text: string) => setLog((l) => [...l.slice(-499), { dir, text, t: Date.now() }]);
  const bad = checkWsUrl(url);

  useEffect(() => () => ws.current?.close(), []);

  const connect = () => {
    if (bad) return;
    ws.current?.close();
    const s = new WebSocket(url.trim());
    s.binaryType = "arraybuffer";
    ws.current = s;
    setState("connecting");
    add("note", `Connecting to ${url.trim()}`);
    s.onopen = () => {
      setState("open");
      add("note", "Connected");
    };
    s.onmessage = (e) =>
      add("in", typeof e.data === "string" ? e.data : `(binary, ${(e.data as ArrayBuffer).byteLength} bytes)`);
    s.onerror = () =>
      add("note", "Connection error. Check the address; phones block ws:// to most servers, so use wss://.");
    s.onclose = (e) => {
      if (ws.current !== s) return;
      setState("closed");
      add("note", `Closed${e.code ? ` (${e.code}${e.reason ? `: ${e.reason}` : ""})` : ""}`);
    };
  };

  const send = () => {
    if (state !== "open" || !msg) return;
    ws.current!.send(msg);
    add("out", msg);
    setMsg("");
  };

  return (
    <>
      <main className="main screen">
        <About def={def} />
        <input
          className="field"
          aria-label="Server address"
          inputMode="url"
          autoCapitalize="off"
          spellCheck={false}
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          disabled={state !== "closed"}
        />
        {bad && url.trim() && (
          <p className="err-inline" role="alert">
            {bad}
          </p>
        )}
        <Section title="Message">
          <textarea
            className="field"
            aria-label="Message to send"
            placeholder={state === "open" ? "Type a message" : "Connect first"}
            rows={3}
            value={msg}
            onChange={(e) => setMsg(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) send();
            }}
          />
        </Section>
        <div className="ws-side">
          <Section
            title="Log"
            right={
              log.length > 0 && (
                <Button onClick={() => setLog([])} aria-label="Clear the log">
                  Clear
                </Button>
              )
            }
          >
            <Card>
              <div className="out mono" role="log" aria-live="polite" style={{ fontSize: 13, lineHeight: "20px" }}>
                {log.length
                  ? log.map((l, i) => (
                      <div
                        key={i}
                        onClick={() => copyText(l.text)}
                        style={{ color: l.dir === "note" ? "var(--ink2)" : undefined }}
                      >
                        {time(l.t)} {l.dir === "in" ? "←" : l.dir === "out" ? "→" : "·"} {l.text}
                      </div>
                    ))
                  : "Nothing yet."}
              </div>
            </Card>
          </Section>
        </div>
      </main>
      <ActionBar note={state === "open" ? "Connected" : state === "connecting" ? "Connecting…" : "Not connected"}>
        {state === "closed" ? (
          <Button variant="primary" grow disabled={!!bad} onClick={connect}>
            Connect
          </Button>
        ) : (
          <>
            <Button onClick={() => ws.current?.close()}>Disconnect</Button>
            <Button variant="primary" grow disabled={state !== "open" || !msg} onClick={send}>
              Send
            </Button>
          </>
        )}
      </ActionBar>
    </>
  );
}
