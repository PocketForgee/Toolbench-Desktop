// The small window behind Toolbench's entry in Explorer's right-click menu (Windows). It runs one tool on the files
// that were clicked: straight away when the defaults are enough, after a few settings when they aren't, then saves
// next to the original. The tools and their engine are the app's own; only this screen is different.
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import menu from "../../crates/explorer-menu/menu.tsv?raw";
import {
  asked,
  besideName,
  extOf,
  flowOf,
  leastFiles,
  takesMany,
  textName,
  toolsFor,
  wantsFolder,
} from "../core/explorer";
import { byteFile, pickFiles, readTextFile, typed, type PickedFile } from "../core/files";
import { fmtBytes, fmtPct } from "../core/format";
import { bytesBody } from "../core/ipc";
import { BIG, inWorker } from "../core/liverun";
import { loadTool } from "../core/registry";
import { useApp } from "../core/store";
import { ToolError, type FileResult, type Stat } from "../core/types";
import { Icon } from "../design/Icon";
import { copyText, errorText, lightCtx, Options, Preview, previewOf, type AnyDef } from "../templates/common";
import { ConfirmHost, ToastHost } from "../ui/feedback";
import { Button, Card, IconButton, List, ListRow, Progress, Section } from "../ui/kit";
import "../ui/quick.css";

const Stage = lazy(() => import("../templates/Stage").then((m) => ({ default: m.Stage })));
const VideoDeck = lazy(() => import("../templates/VideoDeck").then((m) => ({ default: m.VideoDeck })));

export interface QuickJob {
  tool: string | null;
  files: Omit<PickedFile, "mime">[];
}
type Opts = Record<string, unknown>;
interface Out {
  path: string;
  name: string;
  size: number;
}
/** Something a tool found rather than made: figures or text, shown under the file's name. */
interface Found {
  file: PickedFile;
  out: string | Stat[];
}
interface Result {
  outs: Out[];
  found: Found[];
  /** Files that failed while others worked. */
  skipped: string[];
}
type Step =
  | { at: "ask"; error?: string }
  | { at: "work"; p: number }
  | { at: "unsaved"; r: Result; error: string }
  | { at: "done"; r: Result; saved: string[] };

/** "a.tar.gz" is "a". */
const stemOf = (name: string) => name.replace(/(\.tar)?\.[^.]+$/i, "") || name;
const close = () => void getCurrentWindow().close();
const count = (n: number) => `${n} ${n === 1 ? "file" : "files"}`;
const byName = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

/** Text as a file in the app's cache, ready to be saved. */
async function cached(text: string, name: string): Promise<Out> {
  const bytes = new TextEncoder().encode(text);
  const path = await invoke<string>("write_cache", bytesBody(bytes), { headers: { name: "result" } });
  return { path, name, size: bytes.length };
}

/** Runs the tool as its own screen does, on every file. */
async function work(
  def: AnyDef,
  files: PickedFile[],
  opts: Opts,
  signal: AbortSignal,
  onProgress: (p: number) => void,
) {
  const r: Result = { outs: [], found: [], skipped: [] };
  if (def.template === "file") {
    const onFile = (p: { done: number; total: number }) => onProgress(p.done / p.total);
    const res = (await def.run({ files, onFile }, opts, lightCtx(signal))) as FileResult;
    if (!res.outputs.length && res.errors.length) throw new ToolError(res.errors[0]![1]);
    const inputs = files.map((f) => f.name);
    r.outs = res.outputs.map((o) => ({ path: o.path, size: o.size, name: besideName(o.name, inputs, def.name) }));
    if (res.text != null) r.found.push({ file: files[0]!, out: res.text });
    r.skipped = res.errors.map(([i, e]) => `${files[i]?.name ?? "A file"}: ${e}`);
    return r;
  }
  for (const [i, file] of files.entries()) {
    signal.throwIfAborted();
    onProgress(i / files.length);
    try {
      let out: string | Stat[];
      if (def.template === "inspect") {
        out = await def.run(byteFile(file), opts, { ...lightCtx(signal), progress: onProgress });
      } else {
        const text = await readTextFile(file);
        const here = () => def.run(text, opts, lightCtx(signal));
        out = (await (def.worker || text.length > BIG
          ? inWorker(def.id, text, opts, here).done
          : here())) as typeof out;
      }
      const name = typeof out === "string" ? textName(def.id, file.name, out, def.saveName?.(out)) : null;
      if (name) r.outs.push(await cached(out as string, name));
      else r.found.push({ file, out });
    } catch (e) {
      if (files.length === 1) throw e;
      r.skipped.push(`${file.name}: ${errorText(e)}`);
    }
  }
  if (!r.outs.length && !r.found.length) throw new ToolError(r.skipped[0] ?? "There was nothing to save.");
  return r;
}

export default function Quick({ job }: { job: QuickJob }) {
  const [files, setFiles] = useState(() => typed(job.files).sort((a, b) => byName.compare(a.name, b.name)));
  const [def, setDef] = useState<AnyDef | null>(null);
  const [lost, setLost] = useState("");
  const theme = useApp((s) => s.theme);
  useEffect(() => {
    document.documentElement.classList.add("quickwin");
    void useApp.getState().load();
  }, []);
  useEffect(() => {
    getCurrentWindow()
      .setTheme(theme === "system" ? null : theme)
      .catch(() => {});
  }, [theme]);

  const choose = async (id: string, from: PickedFile[]) => {
    const d = (await loadTool(id)) as AnyDef | null;
    if (!d) return setLost("This version of Toolbench doesn't have that tool. Restart Windows to refresh the menu.");
    if (flowOf(d) === "app") return openInApp(id, from).then(close, (e) => setLost(errorText(e)));
    setDef(d);
  };
  const first = useRef(false);
  useEffect(() => {
    if (first.current) return;
    first.current = true;
    if (job.tool) queueMicrotask(() => void choose(job.tool!, files));
  });

  let body = null;
  if (lost || !files.length)
    body = (
      <Message
        title="Can't open that"
        text={lost || "The file isn't there any more, or Windows won't let it be read."}
      />
    );
  else if (def) body = <Run key={def.id} def={def} files={files} setFiles={setFiles} />;
  else if (!job.tool) body = <Find files={files} onPick={(id) => void choose(id, files)} />;
  return (
    <>
      {body}
      <ToastHost />
      <ConfirmHost />
    </>
  );
}

const openInApp = (tool: string, files: PickedFile[]) => invoke("open_in_app", { tool, uris: files.map((f) => f.uri) });

function Message({ title, text }: { title: string; text: string }) {
  return (
    <main className="q-main">
      <h1>{title}</h1>
      <p role="alert">{text}</p>
      <div className="q-bar">
        <Button variant="primary" grow onClick={close}>
          Close
        </Button>
      </div>
    </main>
  );
}

const describe = (files: PickedFile[]) =>
  files.length === 1
    ? `${files[0]!.name} · ${fmtBytes(files[0]!.size)}`
    : `${count(files.length)} · ${fmtBytes(files.reduce((a, f) => a + f.size, 0))}`;

function Run({ def, files, setFiles }: { def: AnyDef; files: PickedFile[]; setFiles(f: PickedFile[]): void }) {
  const need = leastFiles(def.id);
  const ordered = !!def.file?.ordered && files.length > 1;
  const now = flowOf(def) === "run" && files.length >= need && !ordered;
  const [opts, setOpts] = useState<Opts>(() => ({ ...(def.options?.defaults ?? {}) }));
  const [all, setAll] = useState(false);
  const [ran, setRan] = useState(now);
  const [step, setStep] = useState<Step>(now ? { at: "work", p: 0 } : { at: "ask" });
  const abort = useRef<AbortController | null>(null);

  const save = async (r: Result, dir?: string) => {
    if (!r.outs.length) return setStep({ at: "done", r, saved: [] });
    try {
      const names = r.outs.map((o) => o.name);
      const stem = stemOf(files[0]!.name);
      const saved = await invoke<string[]>("save_beside", {
        beside: files[0]!.uri,
        outs: r.outs.map(({ path, name }) => ({ path, name })),
        folder: wantsFolder(def.id, names, files.length) ? stem : null,
        dir: dir ?? null,
      });
      setStep({ at: "done", r, saved });
    } catch (e) {
      setStep({ at: "unsaved", r, error: String(e) });
    }
  };

  const go = async () => {
    const a = new AbortController();
    abort.current = a;
    setRan(true);
    setStep({ at: "work", p: 0 });
    try {
      const r = await work(def, files, opts, a.signal, (p) => {
        if (!a.signal.aborted) setStep({ at: "work", p });
      });
      // A tool that can't stop halfway may finish after Cancel: its result is dropped.
      a.signal.throwIfAborted();
      await save(r);
    } catch (e) {
      const stopped = a.signal.aborted || (e instanceof DOMException && e.name === "AbortError");
      setStep({ at: "ask", error: stopped ? "Cancelled. Nothing was saved." : errorText(e) });
    }
  };

  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void useApp.getState().touch(def.id);
    if (now) queueMicrotask(() => void go());
  });

  // Closing the window stops the work first, so nothing goes on unseen.
  useEffect(() => {
    const off = getCurrentWindow().onCloseRequested(() => abort.current?.abort());
    return () => void off.then((f) => f());
  }, []);
  // Files dropped on the window join the others.
  useEffect(() => {
    const off = listen<QuickJob["files"]>("files", (e) => {
      const more = fits(def, typed(e.payload));
      if (more.length) setFiles(merge(def, files, more));
    });
    return () => void off.then((f) => f());
  }, [def, files, setFiles]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.defaultPrevented || document.querySelector("dialog[open]")) return;
      if (e.key === "Escape" && step.at !== "work") close();
      const box = (e.target as HTMLElement).closest?.("button, a, textarea, select");
      if (e.key === "Enter" && !box)
        document.querySelector<HTMLButtonElement>(".q-bar .primary:not(:disabled)")?.click();
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  });

  const app = () => openInApp(def.id, files).then(close, (e) => setStep({ at: "ask", error: String(e) }));
  const inApp = (
    <button type="button" className="lnk" onClick={app}>
      Open in Toolbench
    </button>
  );
  const head = (
    <header className="q-head">
      <h1>{def.name}</h1>
      <p>{describe(files)}</p>
    </header>
  );

  if (step.at === "work")
    return (
      <main className="q-main">
        {head}
        <div className="q-work" role="status">
          <Progress value={step.p || 0.04} label={def.file?.verb[0] ?? "Working"} />
          <p>{def.file?.verb[0] ?? "Working"}…</p>
        </div>
        <div className="q-bar">
          <Button grow onClick={() => abort.current?.abort()}>
            Cancel
          </Button>
        </div>
      </main>
    );

  if (step.at === "unsaved")
    return (
      <main className="q-main">
        {head}
        <div className="errcard" role="alert">
          <b>Not saved yet. </b>
          {step.error}
        </div>
        <div className="q-bar">
          <Button onClick={close}>Don't save</Button>
          <Button
            variant="primary"
            grow
            onClick={async () => {
              const dir = await invoke<string | null>("pick_save_folder");
              if (dir) await save(step.r, dir);
            }}
          >
            Choose a folder
          </Button>
        </div>
      </main>
    );

  if (step.at === "done") {
    const { r, saved } = step;
    const before = files.reduce((a, f) => a + f.size, 0);
    const after = r.outs.reduce((a, o) => a + o.size, 0);
    const words = r.found.filter((f) => typeof f.out === "string").map((f) => f.out as string);
    const text = words.join("\n\n");
    const again = def.options && (
      <button type="button" className="lnk" onClick={() => setStep({ at: "ask" })}>
        Change settings
      </button>
    );
    return (
      <main className="q-main">
        {head}
        {saved.length > 0 && (
          <Card className="q-saved">
            <p className="q-ok" role="status">
              <Icon name="check" size={20} />
              <b>{saved.length === 1 ? "Saved" : `Saved ${count(saved.length)}`}</b>
              {/compress|optimi|target-size/.test(def.id) && after < before && (
                <span className="pill num">
                  {fmtBytes(before)} → {fmtBytes(after)} ({fmtPct(before, after)})
                </span>
              )}
            </p>
            <ul className="q-names">
              {saved.slice(0, 5).map((p) => (
                <li key={p} title={p}>
                  {p.split("\\").pop()}
                </li>
              ))}
              {saved.length > 5 && <li>and {saved.length - 5} more</li>}
            </ul>
          </Card>
        )}
        {r.skipped.length > 0 && (
          <div className="errcard" role="status">
            <b>{r.skipped.length} skipped. </b>
            {r.skipped.slice(0, 3).join(" ")}
          </div>
        )}
        {r.found.map((f) => (
          <FoundView key={f.file.uri} def={def} opts={opts} f={f} many={files.length > 1} />
        ))}
        {!saved.length && !r.found.length && <p>The tool finished, but there was nothing to save.</p>}
        <p className="q-more">
          {again}
          {inApp}
        </p>
        <div className="q-bar">
          <Button onClick={close}>Close</Button>
          {saved.length ? (
            <Button variant="primary" grow icon="folder" onClick={() => void invoke("reveal", { path: saved[0] })}>
              Show in folder
            </Button>
          ) : (
            text && (
              <>
                <Button
                  icon="save"
                  onClick={async () => {
                    const stem = stemOf(files[0]!.name);
                    await save({ ...r, outs: [await cached(text, `${stem}-${def.id}.txt`)] });
                  }}
                >
                  Save
                </Button>
                <Button variant="primary" grow onClick={() => copyText(text)}>
                  Copy
                </Button>
              </>
            )
          )}
        </div>
      </main>
    );
  }

  // Settings, more files, or both.
  const keys = asked(def.id);
  const fields = def.options?.fields ?? [];
  // After a run "Change settings" and an error show everything; before it, only what the tool can't guess.
  const few = !!keys && !all && !ran;
  const shown = few ? fields.filter((f) => keys!.includes(f.key)) : fields;
  const short = files.length < need;
  const listed = short || (def.file?.many && files.length > 1) || ordered;
  const add = async () => {
    const more = await pickFiles(def.file?.accept ?? [], true, def.file?.exts);
    if (more.length) setFiles(merge(def, files, fits(def, more)));
  };
  return (
    <main className="q-main">
      {head}
      {step.error && (
        <div className="errcard" role="alert">
          {step.error}
        </div>
      )}
      {def.io.in === "video" && (def.timeline || def.stage) && files[0] && (
        <Suspense>
          <VideoDeck key={files[0].uri} def={def} file={files[0]} count={files.length} opts={opts} setOpts={setOpts} />
        </Suspense>
      )}
      {def.io.in === "image[]" && def.stage && (
        <Suspense>
          <Stage def={def} file={files[0]} count={files.length} opts={opts} setOpts={setOpts} />
        </Suspense>
      )}
      {listed && (
        <Section
          title={short ? "Add another file" : count(files.length)}
          right={
            <button type="button" className="lnk" onClick={add}>
              Add files
            </button>
          }
        >
          <Card>
            <List>
              {files.map((f, i) => (
                <li key={f.uri} className="q-file">
                  <span title={f.uri}>{f.name}</span>
                  {def.file?.ordered && i > 0 && (
                    <IconButton
                      icon="up"
                      size={20}
                      label={`Move ${f.name} up`}
                      onClick={() => setFiles([...files.slice(0, i - 1), f, files[i - 1]!, ...files.slice(i + 1)])}
                    />
                  )}
                  {files.length > 1 && (
                    <IconButton
                      icon="x"
                      size={20}
                      label={`Remove ${f.name}`}
                      onClick={() => setFiles(files.filter((x) => x !== f))}
                    />
                  )}
                </li>
              ))}
            </List>
          </Card>
        </Section>
      )}
      {shown.length > 0 && <Options fields={shown} value={opts} onChange={setOpts} />}
      <p className="q-more">
        {few && shown.length < fields.length && (
          <button type="button" className="lnk" onClick={() => setAll(true)}>
            More settings
          </button>
        )}
        {inApp}
      </p>
      <div className="q-bar">
        <Button onClick={close}>Close</Button>
        {short ? (
          <Button variant="primary" grow icon="plus" onClick={add}>
            Add files
          </Button>
        ) : (
          <Button variant="primary" grow onClick={() => void go()}>
            {def.file?.verb[1] ?? "Run"}
          </Button>
        )}
      </div>
    </main>
  );
}

/** The files a tool can read, each once; a tool for one file keeps the newest. */
const fits = (def: AnyDef, files: PickedFile[]) => {
  const exts = def.file?.exts ?? def.inspect?.exts ?? [];
  return files.filter((f) => !exts.length || exts.includes(extOf(f.name)));
};
const merge = (def: AnyDef, old: PickedFile[], more: PickedFile[]) =>
  takesMany(def, flowOf(def))
    ? [...old, ...more.filter((f) => !old.some((o) => o.uri === f.uri))]
    : more.length
      ? more.slice(0, 1)
      : old;

function FoundView({ def, opts, f, many }: { def: AnyDef; opts: Opts; f: Found; many: boolean }) {
  const boxes = def.template === "file" ? [] : previewOf(def, f.out, opts, byteFile(f.file));
  return (
    <Section title={many && def.template !== "file" ? f.file.name : "Result"}>
      {typeof f.out === "string" ? (
        f.out && (
          <Card>
            <div className="out">{f.out.length > 200_000 ? f.out.slice(0, 200_000) + "\n…" : f.out}</div>
          </Card>
        )
      ) : (
        <div className="stats">
          {f.out.map((s) => (
            <button type="button" key={s.label} onClick={() => copyText(s.value)} title="Click to copy">
              <b>{s.value}</b>
              <span>{s.label}</span>
            </button>
          ))}
        </div>
      )}
      <Preview boxes={boxes} />
    </Section>
  );
}

/** Every tool for these files, with a search. */
function Find({ files, onPick }: { files: PickedFile[]; onPick(id: string): void }) {
  const [q, setQ] = useState("");
  const [groups] = useState(() => toolsFor(menu, [...new Set(files.map((f) => extOf(f.name)))], files.length));
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const hits = groups
    .map(([g, list]) => [g, list.filter((t) => words.every((w) => t.title.toLowerCase().includes(w)))] as const)
    .filter(([, list]) => list.length);
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && close();
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, []);
  return (
    <main className="q-main">
      <header className="q-head">
        <h1>Find a tool</h1>
        <p>{describe(files)}</p>
      </header>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const top = hits[0]?.[1][0];
          if (top) onPick(top.id);
        }}
      >
        <input
          className="field"
          type="search"
          autoFocus
          aria-label="Search tools for this file"
          placeholder="Search tools for this file"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </form>
      {hits.map(([g, list]) => (
        <Section key={g} title={g}>
          <Card>
            <List>
              {list.map((t) => (
                <li key={t.id}>
                  <ListRow title={t.title} onClick={() => onPick(t.id)} />
                </li>
              ))}
            </List>
          </Card>
        </Section>
      ))}
      {!hits.length && <p>No tool for this file matches “{q}”.</p>}
    </main>
  );
}
