// JSON Studio: paste or open JSON, see it as a tree you can fold, query it with JSONPath, and format,
// minify or sort it. Everything runs in the web view (src/tools/_lib/jsonx.ts); files up to 10 MB.
import { useMemo, useState } from "react";
import { pickFiles, readTextFile } from "../../core/files";
import { fmtBytes, fmtInt } from "../../core/format";
import { ActionBar } from "../../shell/frame";
import { useOpener } from "../../shell/opener";
import { useUnsaved } from "../../shell/unsaved";
import { About, copyText, errorText, saveText, type AnyDef } from "../../templates/common";
import { Button, Card, Segmented } from "../../ui/kit";
import { isObj, parseJson, query, sortKeys, type Json } from "../../tools/_lib/jsonx";

const SAMPLE =
  '{\n  "store": "Corner Books",\n  "open": true,\n  "books": [\n    { "title": "Rain", "price": 8.5, "tags": ["poetry"] },\n    { "title": "Rivers", "price": 12, "tags": [] }\n  ]\n}';

/** How many values and how deep. */
export function measure(v: Json, depth = 1): { values: number; depth: number } {
  if (Array.isArray(v) || isObj(v)) {
    const kids = Array.isArray(v) ? v : Object.values(v);
    let values = 1;
    let d = depth;
    for (const k of kids) {
      const m = measure(k, depth + 1);
      values += m.values;
      d = Math.max(d, m.depth);
    }
    return { values, depth: d };
  }
  return { values: 1, depth };
}

const scalar = (v: Json) => (typeof v === "string" ? JSON.stringify(v) : String(v));
const color = (v: Json) =>
  typeof v === "string" ? "#5E8C61" : typeof v === "number" ? "#4A6F96" : v === null ? "var(--ink3)" : "#9B5D73";

function Node({ k, v, path, open: start }: { k: string | null; v: Json; path: string; open: boolean }) {
  const [open, setOpen] = useState(start);
  const [more, setMore] = useState(200);
  const label = k === null ? null : <span style={{ color: "var(--ink)" }}>{k}: </span>;
  if (!(Array.isArray(v) || isObj(v)))
    return (
      <li title={path}>
        {label}
        <span style={{ color: color(v), overflowWrap: "anywhere" }}>{scalar(v)}</span>
      </li>
    );
  const entries: [string, Json][] = Array.isArray(v) ? v.map((x, i) => [String(i), x]) : Object.entries(v);
  const brief = Array.isArray(v) ? `[${fmtInt(entries.length)}]` : `{${fmtInt(entries.length)}}`;
  return (
    <li>
      <button
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        title={path}
        style={{
          border: 0,
          background: "none",
          padding: "2px 0",
          font: "inherit",
          color: "inherit",
          cursor: "pointer",
          minHeight: 28,
        }}
      >
        <span aria-hidden style={{ display: "inline-block", width: "1.2em", color: "var(--ink3)" }}>
          {open ? "▾" : "▸"}
        </span>
        {label}
        <span style={{ color: "var(--ink3)" }}>{brief}</span>
      </button>
      {open && (
        <ul style={{ listStyle: "none", margin: 0, paddingLeft: "1.2em", borderLeft: "1px solid var(--line)" }}>
          {entries.slice(0, more).map(([ck, cv]) => (
            <Node
              key={ck}
              k={Array.isArray(v) ? `[${ck}]` : ck}
              v={cv}
              path={
                Array.isArray(v)
                  ? `${path}[${ck}]`
                  : /^[A-Za-z_$][\w$]*$/.test(ck)
                    ? `${path}.${ck}`
                    : `${path}[${JSON.stringify(ck)}]`
              }
              open={false}
            />
          ))}
          {entries.length > more && (
            <li>
              <Button onClick={() => setMore(more + 500)}>
                Show {fmtInt(Math.min(500, entries.length - more))} more
              </Button>
            </li>
          )}
        </ul>
      )}
    </li>
  );
}

export default function JsonStudio({ def }: { def: AnyDef }) {
  const [text, setText] = useState(SAMPLE);
  const [name, setName] = useState("data.json");
  const [mode, setMode] = useState<"tree" | "text">("tree");
  const [path, setPath] = useState("$.books[*].title");
  const [err, setErr] = useState<string | null>(null);

  const parsed = useMemo((): { v: Json } | { e: string } => {
    if (!text.trim()) return { e: "Paste JSON or open a file." };
    try {
      return { v: parseJson(text, "This JSON") };
    } catch (e) {
      return { e: errorText(e) };
    }
  }, [text]);
  const v = "v" in parsed ? parsed.v : undefined;
  const stats = useMemo(() => (v === undefined ? null : measure(v)), [v]);
  const hits = useMemo(() => {
    if (v === undefined || !path.trim()) return null;
    try {
      return { list: query(path.trim(), v), e: null };
    } catch (e) {
      return { list: null, e: errorText(e) };
    }
  }, [v, path]);

  // Typed text asks only before a file replaces it.
  const { kept, free } = useUnsaved(text, !!text.trim(), false);
  const open = async () => {
    setErr(null);
    const [f] = await pickFiles(["application/json", "text/plain", "application/octet-stream"], false);
    if (!f || !(await free())) return;
    if (f.size > 10 << 20) return setErr("This file is over 10 MB. Use the CSV and data tools for big files.");
    try {
      const t = await readTextFile(f);
      setText(t);
      kept(t);
      setName(f.name);
    } catch (e) {
      setErr(errorText(e));
    }
  };
  useOpener(open);
  const rewrite = (f: (v: Json) => string) => v !== undefined && setText(f(v));

  return (
    <>
      <main className="main screen">
        <About def={def} />
        <Card>
          <Segmented<"tree" | "text">
            value={mode}
            onChange={setMode}
            choices={[
              ["tree", "Tree"],
              ["text", "Text"],
            ]}
          />
          {mode === "text" && (
            <textarea
              className="input"
              aria-label="JSON"
              spellCheck={false}
              value={text}
              onChange={(e) => setText(e.target.value)}
              style={{
                width: "100%",
                minHeight: 280,
                marginTop: 8,
                fontFamily: "var(--mono, monospace)",
                fontSize: 13,
              }}
            />
          )}
          {"e" in parsed ? (
            <p className="err-inline" role="alert" style={{ marginTop: 8 }}>
              {parsed.e}
            </p>
          ) : (
            <p className="what" style={{ marginTop: 8 }}>
              Valid · {fmtInt(stats!.values)} values · {stats!.depth} deep ·{" "}
              {fmtBytes(new TextEncoder().encode(text).length)}
            </p>
          )}
          {mode === "tree" && v !== undefined && (
            <ul
              style={{
                listStyle: "none",
                margin: "8px 0 0",
                padding: 0,
                fontFamily: "var(--mono, monospace)",
                fontSize: 13,
              }}
            >
              <Node k={null} v={v} path="$" open />
            </ul>
          )}
        </Card>
        <div className="ws-side">
          <Card>
            <label className="what" htmlFor="jp">
              JSONPath
            </label>
            <input
              id="jp"
              className="input"
              value={path}
              spellCheck={false}
              onChange={(e) => setPath(e.target.value)}
              placeholder="$.items[?(@.price < 10)].name"
            />
            {hits?.e && (
              <p className="err-inline" role="alert">
                {hits.e}
              </p>
            )}
            {hits?.list && (
              <>
                <p className="what">{hits.list.length === 1 ? "1 match" : `${fmtInt(hits.list.length)} matches`}</p>
                <ul
                  style={{
                    listStyle: "none",
                    margin: 0,
                    padding: 0,
                    fontFamily: "var(--mono, monospace)",
                    fontSize: 13,
                  }}
                >
                  {hits.list.slice(0, 200).map((h, i) => (
                    <li
                      key={i}
                      style={{ padding: "4px 0", borderBottom: "1px solid var(--line)", overflowWrap: "anywhere" }}
                    >
                      <span style={{ color: "var(--ink3)" }}>{h.path}</span> {JSON.stringify(h.value)?.slice(0, 300)}
                    </li>
                  ))}
                </ul>
                {hits.list.length > 0 && (
                  <Button
                    onClick={() =>
                      void copyText(
                        JSON.stringify(
                          hits.list.map((h) => h.value),
                          null,
                          2,
                        ),
                      )
                    }
                  >
                    Copy matches
                  </Button>
                )}
              </>
            )}
          </Card>
        </div>
        {err && (
          <p className="err-inline" role="alert">
            {err}
          </p>
        )}
      </main>
      <ActionBar>
        <Button onClick={() => void open()}>Open</Button>
        <Button disabled={v === undefined} onClick={() => rewrite((x) => JSON.stringify(x, null, 2))}>
          Format
        </Button>
        <Button disabled={v === undefined} onClick={() => rewrite((x) => JSON.stringify(x))}>
          Minify
        </Button>
        <Button disabled={v === undefined} onClick={() => rewrite((x) => JSON.stringify(sortKeys(x), null, 2))}>
          Sort keys
        </Button>
        <Button variant="primary" disabled={!text.trim()} onClick={() => void saveText(name, text, "application/json")}>
          Save
        </Button>
      </ActionBar>
    </>
  );
}
