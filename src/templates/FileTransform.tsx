// Files in → files out, with options, a live estimate, per-file progress, cancel, save and Send to
// (PHASE-02 step 5; the Image Compressor screen of 07-android). A running batch outlives the screen, so it
// keeps going when the user goes back and a toast says when it is done; otherwise leaving starts the tool afresh.
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { create, type StoreApi, type UseBoundStore } from "zustand";
import { byId, hue, PLATFORM } from "../core/catalog";
import { pickFiles, saveFileAs, saveFiles, shareFiles, shareText, showSaved, savedIn } from "../core/files";
import { fmtBytes, fmtPct } from "../core/format";
import { inTauri } from "../core/ipc";
import { estimateImages, probeImage } from "../core/jobs";
import { takeHandoff } from "../core/pipeline";
import type { FileRef, FileResult, FileSpec } from "../core/types";
import { Icon } from "../design/Icon";
import type { IconName } from "../design/icons";
import { ActionBar } from "../shell/frame";
import { useOpener } from "../shell/opener";
import { confirmBox, toast } from "../ui/feedback";
import {
  Button,
  Card,
  ChainLine,
  DropArea,
  IconBadge,
  IconButton,
  List,
  Progress,
  Section,
  dropKind,
  type DropKind,
  DoneMark,
  ResultBars,
} from "../ui/kit";
import { PC, useFlip } from "../ui/motion";
import { goWord, MadeFiles, Start } from "../ui/pcStart";
import { About, copyText, errorText, lightCtx, Options, SendTo, type AnyDef, shrinks } from "./common";
import { pageScroller } from "../core/page";
import { taskbar } from "../core/taskbar";
import { setUnsaved } from "../core/unsaved";
// The preview window loads with the first image or video tool, not at startup.
const Stage = lazy(() => import("./Stage").then((m) => ({ default: m.Stage })));
const Outputs = lazy(() => import("./Stage").then((m) => ({ default: m.Outputs })));
const Peek = lazy(() => import("./Stage").then((m) => ({ default: m.Peek })));
const VideoDeck = lazy(() => import("./VideoDeck").then((m) => ({ default: m.VideoDeck })));

type Status = "loading" | "ready" | "error" | "working" | "done";
interface Item {
  key: number;
  file: FileRef;
  status: Status;
  error?: string;
  thumb?: string;
  width?: number;
  height?: number;
  out?: FileResult["outputs"][number];
}
interface Session {
  items: Item[];
  opts: Record<string, unknown>;
  from?: string;
  working: boolean;
  /** Fraction of files finished while working. */
  progress: number;
  result: FileResult | null;
  saved: boolean;
  /** The files a run was given, by the outputs' `index`. */
  sources?: (string | undefined)[];
  estimate: { before: number; after: number } | null;
  lastError?: string;
  abort?: AbortController;
}

let keys = 0;
const sessions = new Map<string, UseBoundStore<StoreApi<Session>>>();
const resets = new Map<string, ReturnType<typeof setTimeout>>();

const waiting = (st: Session) => !!st.result?.outputs.length && !st.saved;
/** Leaving the screen forgets the files and result, unless a batch is still running, or on Windows, where one click
 * leaves, the result isn't saved yet. Deferred a tick, so a
 * remount in the same tick (React's dev double mount) keeps it. */
function forgetLater(id: string) {
  resets.set(
    id,
    setTimeout(() => {
      resets.delete(id);
      const st = sessions.get(id)?.getState();
      if (!st || !(st.working || (PLATFORM === "windows" && waiting(st)))) sessions.delete(id);
    }, 0),
  );
}
function sessionOf(def: AnyDef) {
  let s = sessions.get(def.id);
  if (!s) {
    s = create<Session>(() => ({
      items: [],
      opts: { ...(def.options?.defaults ?? {}) },
      working: false,
      progress: 0,
      result: null,
      saved: false,
      estimate: null,
    }));
    s.subscribe((st) => setUnsaved(`result:${def.id}`, waiting(st) ? "result" : null));
    sessions.set(def.id, s);
  }
  return s;
}

const ext = (name: string) => (name.split(".").pop() ?? "").toLowerCase();
const plural = (spec: FileSpec, n: number) => `${n} ${n === 1 ? spec.noun[0] : spec.noun[1]}`;

function add(def: AnyDef, files: FileRef[]) {
  const spec = def.file!;
  const s = sessionOf(def);
  const fresh: Item[] = files.map((file) => {
    const ok = !spec.exts.length || spec.exts.includes(ext(file.name));
    return ok
      ? { key: ++keys, file, status: spec.thumbs ? "loading" : "ready" }
      : { key: ++keys, file, status: "error", error: spec.reject };
  });
  s.setState((st) => ({ items: [...st.items, ...fresh], result: null, saved: false, lastError: undefined }));
  if (spec.thumbs)
    void readThumbs(
      def,
      fresh.filter((i) => i.status === "loading"),
    );
}

async function readThumbs(def: AnyDef, items: Item[]) {
  const s = sessionOf(def);
  const set = (key: number, patch: Partial<Item>) =>
    s.setState((st) => ({ items: st.items.map((i) => (i.key === key ? { ...i, ...patch } : i)) }));
  // Two at a time on a phone: each read decodes a whole photo.
  const queue = [...items];
  const worker = async () => {
    for (let it = queue.shift(); it; it = queue.shift()) {
      if (!inTauri()) {
        set(it.key, { status: "ready", thumb: it.file.uri });
        continue;
      }
      try {
        const p = await probeImage(it.file, PC ? 480 : undefined);
        set(it.key, { status: "ready", thumb: convertFileSrc(p.thumb), width: p.width, height: p.height });
      } catch (e) {
        set(it.key, { status: "error", error: errorText(e) });
      }
    }
  };
  await Promise.all(Array.from({ length: PLATFORM === "windows" ? 6 : 2 }, worker));
}

async function run(def: AnyDef) {
  const s = sessionOf(def);
  const st = s.getState();
  const items = st.items.filter((i) => i.status !== "error");
  if (!items.length) return;
  const abort = new AbortController();
  s.setState({
    working: true,
    progress: 0,
    abort,
    lastError: undefined,
    result: null,
    saved: false,
    sources: items.map((i) => i.file.uri),
    items: st.items.map((i) => (i.status === "error" ? i : { ...i, status: "working", out: undefined })),
  });
  taskbar(def.id, 0);
  const keyAt = items.map((i) => i.key);
  try {
    const result = (await def.run(
      {
        files: items.map((i) => i.file),
        onFile: (p: { index: number; done: number; total: number; error: string | null }) => {
          if (s.getState().working) taskbar(def.id, p.done / p.total);
          s.setState((cur) => ({
            progress: p.done / p.total,
            items: def.file!.many
              ? cur.items
              : cur.items.map((i) =>
                  i.key === keyAt[p.index]
                    ? { ...i, status: p.error ? "error" : "done", error: p.error ?? undefined }
                    : i,
                ),
          }));
        },
      },
      st.opts,
      { ...lightCtx(abort.signal) },
    )) as FileResult;
    s.setState((cur) => ({
      working: false,
      result,
      items: cur.items.map((i) => {
        const at = keyAt.indexOf(i.key);
        if (at < 0) return i;
        const err = result.errors.find(([ix]) => ix === at);
        if (err) return { ...i, status: "error", error: err[1] };
        return { ...i, status: "done", out: def.file!.many ? undefined : result.outputs.find((o) => o.index === at) };
      }),
    }));
    const n = result.outputs.length;
    if (n && !location.hash.includes(`/tool/${def.id}`))
      toast(`${def.name} is done`, def.file!.many ? result.outputs[0]!.name : plural(def.file!, n));
  } catch (e) {
    const cancelled = e instanceof DOMException && e.name === "AbortError";
    s.setState((cur) => ({
      working: false,
      lastError: cancelled ? undefined : errorText(e),
      items: cur.items.map((i) =>
        i.status === "working" || i.status === "done" ? { ...i, status: "ready", out: undefined } : i,
      ),
    }));
    if (cancelled) toast("Cancelled", "Nothing was changed");
  } finally {
    taskbar(def.id, null);
  }
}

/** Asks before an unsaved result makes room for new files. */
async function mayRestart(def: AnyDef, st: Session) {
  if (!waiting(st)) return true;
  const made = plural(def.file!, st.result!.outputs.length);
  return confirmBox("Start again?", `${made} made here haven't been saved yet.`, "Start again");
}

function totals(st: Session) {
  const outs = st.result?.outputs ?? [];
  const usedIdx = new Set(outs.map((o) => o.index));
  const inputs = st.items.filter((i) => i.status === "done" || (st.result && usedIdx.size && i.status !== "error"));
  const before = inputs.reduce((a, i) => a + Math.max(0, i.file.size), 0);
  const after = outs.reduce((a, o) => a + o.size, 0);
  return { before, after, count: outs.length };
}

export function FileTransform({ def }: { def: AnyDef }) {
  const spec = def.file!;
  clearTimeout(resets.get(def.id));
  const use = sessionOf(def);
  const st = use();
  const [saving, setSaving] = useState(false);
  const rows = useRef<HTMLUListElement>(null);
  useFlip(rows, st.items.map((i) => i.key).join());
  useEffect(() => {
    clearTimeout(resets.get(def.id));
    return () => forgetLater(def.id);
  }, [def.id]);

  // Files handed over by Open with, Share, or Send to.
  useEffect(() => {
    const h = takeHandoff(def.id);
    if (h && Array.isArray(h.value))
      void (async () => {
        // Work or a result left here earlier (Windows).
        if (PLATFORM === "windows") {
          if (use.getState().working) return toast("Still working", "Open the file again when it is done");
          if (!(await mayRestart(def, use.getState()))) return;
        }
        use.setState({ items: [], result: null, saved: false, from: h.from ? byId.get(h.from)?.name : undefined });
        add(def, h.value as FileRef[]);
      })();
  }, [def, use]);

  const ready = st.items.filter((i) => i.status === "ready");
  const valid = st.items.filter((i) => i.status !== "error");
  const errors = st.items.length - valid.length;
  const loading = st.items.some((i) => i.status === "loading");
  const done = !!st.result && !st.working;
  const phase = !st.items.length ? "empty" : st.working ? "working" : done ? "done" : "ready";

  // Live estimate from up to three photos, scaled to the batch.
  const sampleKey = ready
    .slice(0, 3)
    .map((i) => i.key)
    .join(",");
  const totalBefore = ready.reduce((a, i) => a + Math.max(0, i.file.size), 0);
  useEffect(() => {
    if (!spec.estimate || !inTauri() || !sampleKey || phase !== "ready") return;
    let live = true;
    const h = setTimeout(async () => {
      const sample = use.getState().items.filter((i) => sampleKey.split(",").includes(String(i.key)));
      try {
        const e = await estimateImages(
          sample.map((i) => i.file),
          st.opts,
        );
        if (live && e.before)
          use.setState({ estimate: { before: totalBefore, after: Math.round((totalBefore * e.after) / e.before) } });
      } catch {
        if (live) use.setState({ estimate: null });
      }
    }, 300);
    use.setState({ estimate: null });
    return () => {
      live = false;
      clearTimeout(h);
    };
  }, [spec.estimate, sampleKey, totalBefore, st.opts, phase, use]);

  const pick = async () => add(def, await pickFiles(spec.accept, true, spec.exts));
  // Dropped files join the list; after a result they start a new one, and while it runs they wait.
  useOpener(async () => {
    if (st.working) return toast("Still working", "Drop the files again when it is done");
    // Chosen first: backing out of the dialog keeps the result.
    const files = await pickFiles(spec.accept, true, spec.exts);
    if (!files.length || !(await mayRestart(def, use.getState()))) return;
    if (use.getState().result) use.setState({ items: [], result: null, saved: false, from: undefined, estimate: null });
    add(def, files);
  });
  const clearAll = async () => {
    const unsaved = done && !st.saved;
    if (unsaved) {
      const n = st.result!.outputs.length;
      if (!(await confirmBox(`Clear ${plural(spec, n)}?`, "They haven't been saved or sent anywhere yet.", "Clear")))
        return;
    }
    use.setState({ items: [], result: null, saved: false, lastError: undefined, from: undefined, estimate: null });
  };
  /** Saves where Settings says, or in `dir`. */
  const save = async (dir?: string) => {
    setSaving(true);
    try {
      const n = await saveFiles(
        st.result!.outputs.map((o) => ({ ...o, beside: st.sources?.[o.index] })),
        dir,
      );
      if (n) {
        use.setState({ saved: true });
        toast(
          n === 1 ? `Saved ${st.result!.outputs[0]!.name}` : `Saved ${n} files`,
          PLATFORM === "windows" ? `In ${savedIn()}` : "In your Downloads folder",
          showSaved(),
        );
      }
    } catch (e) {
      use.setState({ lastError: errorText(e) });
    } finally {
      setSaving(false);
    }
  };
  const saveAs = async () => {
    try {
      if (st.result!.outputs.length > 1) {
        const dir = await invoke<string | null>("pick_save_folder");
        return void (dir && (await save(dir)));
      }
      if (!(await saveFileAs(st.result!.outputs[0]!))) return;
      use.setState({ saved: true });
      toast("Saved", undefined, showSaved());
    } catch (e) {
      use.setState({ lastError: errorText(e) });
    }
  };
  const share = async () => {
    try {
      await shareFiles(st.result!.outputs, def.name);
    } catch (e) {
      use.setState({ lastError: errorText(e) });
    }
  };
  const editSettings = () => {
    use.setState({
      result: null,
      items: st.items.map((i) => (i.status === "done" ? { ...i, status: "ready", out: undefined } : i)),
    });
    pageScroller().scrollTo(0, 0);
  };
  /** A fresh start with new files; the settings stay. */
  const again = async () => {
    if (!(await mayRestart(def, st))) return;
    use.setState({ items: [], result: null, saved: false, lastError: undefined, from: undefined, estimate: null });
    pageScroller().scrollTo(0, 0);
  };
  const t = totals(st);
  const outIo = def.io.out;
  // Only tools that draw on the picture (crop, turn, blur a box) get the big preview; the rest show a thumbnail
  // in the file's row that opens full screen, so the options and the button stay in view.
  const stageable = !!def.stage && def.io.in === "image[]";
  // Every video tool plays the video at the top, with a timeline under it.
  const deck = def.io.in === "video" && inTauri();
  const peekable = inTauri() && (def.io.in === "image[]" || def.io.in === "video");
  const art = dropKind(def.io.in, spec.exts);
  const options = def.options && (
    <Section title="Options">
      <Options
        fields={def.options.fields}
        value={st.opts}
        onChange={(opts) => use.setState({ opts })}
        locked={st.working}
      />
    </Section>
  );

  // Choose files, with the options right under it: they can be set before any file is picked.
  if (phase === "empty")
    return PC ? (
      <main className="main screen">
        <Start
          def={def}
          title={`Add ${spec.noun[1]}`}
          note={spec.hand}
          button={`Choose ${spec.noun[1]}`}
          onPick={pick}
          side={options}
        />
      </main>
    ) : (
      <main className="main screen">
        <About def={def} />
        <DropArea compact art={art} title={`Choose ${spec.noun[1]}`} text={spec.hint} note={spec.hand}>
          <Button variant="primary" icon="plus" onClick={pick}>
            Choose {spec.noun[1]}
          </Button>
        </DropArea>
        {options && <div className="ws-side">{options}</div>}
      </main>
    );

  const outs = st.result?.outputs ?? [];
  const textOnly = done && !outs.length && st.result?.text != null;
  const skipped = st.items.filter((i) => i.status === "error");
  // On Windows a compressor's result leads with the figure and its bars (DESIGN.md §7).
  const smaller = PC && shrinks(def.id) && t.before > 0 && t.after < t.before;
  const rescard = outs.length > 0 && (
    <Card className="rescard mt-2">
      <div className="row">
        <IconBadge icon={OUT_ICON[art] ?? "file"} tint={hue(byId.get(def.id)?.category ?? "Files")} />
        <span className="tx">
          <span className="t">{outs.length === 1 ? outs[0]!.name : plural(spec, outs.length)}</span>
          <span className="s num">{spec.many ? `${plural(spec, valid.length)} in one file` : fmtBytes(t.after)}</span>
        </span>
        {PC && <DoneMark />}
      </div>
      {smaller && (
        <div className="shrunk">
          <div className="big num">{fmtPct(t.before, t.after)}</div>
          <ResultBars before={t.before} after={t.after} format={fmtBytes} />
        </div>
      )}
      <p className="badges">
        <span className={st.saved ? "pill ok" : "pill"}>
          {st.saved ? (PLATFORM === "windows" ? "Saved" : "Saved to Downloads") : "Not saved yet"}
        </span>
        {!smaller && t.before > 0 && t.after < t.before && (
          <span className="pill num">
            {fmtBytes(t.after)}, {fmtPct(t.before, t.after).replace(/^\D/, "")} smaller
          </span>
        )}
      </p>
      {st.result?.text != null && (
        <p className="found">
          <Icon name="inspect" size={16} />
          {st.result.text}
        </p>
      )}
      {def.options && (
        <button type="button" className="lnk edit" onClick={editSettings}>
          <Icon name="sliders" size={16} /> Edit settings and run again
        </button>
      )}
    </Card>
  );
  const textCard = textOnly && (
    <Card className="mt-2">
      <div className="out" role="status">
        {st.result!.text}
      </div>
    </Card>
  );
  const skippedNote = skipped.length > 0 && (
    <p className="errnote" role="status">
      {skipped.length} skipped: {skipped[0]!.file.name}
      {skipped[0]!.error ? `, ${skipped[0]!.error}` : ""}
    </p>
  );
  return (
    <>
      <main className="main screen" style={done && !PC ? { paddingBottom: 190 } : undefined}>
        {st.from && <ChainLine from={st.from} what={plural(spec, valid.length)} />}
        {st.lastError && (
          <div className="errcard" role="alert" style={{ marginTop: 8 }}>
            <b>Stopped. </b>
            {st.lastError}
          </div>
        )}
        {done ? (
          <>
            {st.result && (
              <Suspense>
                <Outputs result={st.result} />
              </Suspense>
            )}
            {PC && outs[0] && !outs.some((o) => /^(image|video|audio)\//.test(o.mime)) && <MadeFiles outs={outs} />}
            {!PC && rescard}
            {textCard}
            {!PC && skippedNote}
            {outs.length > 0 && (
              <div className="ws-side">
                {PC && rescard}
                {PC && skippedNote}
                <SendTo from={def.id} io={outIo} value={outs} what={nounOf(spec, outs.length)} />
              </div>
            )}
          </>
        ) : (
          <>
            {phase === "ready" && deck && valid[0] && (
              <Suspense>
                <VideoDeck
                  key={valid[0].key}
                  def={def}
                  file={valid[0].file}
                  count={valid.length}
                  opts={st.opts}
                  setOpts={(opts) => use.setState({ opts })}
                />
              </Suspense>
            )}
            {phase === "ready" && stageable && (
              <Suspense>
                <Stage
                  def={def}
                  file={valid[0]?.file}
                  count={valid.length}
                  opts={st.opts}
                  setOpts={(opts) => use.setState({ opts })}
                />
              </Suspense>
            )}
            <div className="files" data-grid={(PC && spec.thumbs && !stageable && !deck) || undefined}>
              <Section
                title={plural(spec, valid.length)}
                right={
                  <span style={{ display: "flex", gap: 16, alignItems: "baseline" }}>
                    {errors > 0 && <small>{errors} skipped</small>}
                    {!st.working && (
                      <>
                        <button type="button" className="lnk" onClick={pick}>
                          Add
                        </button>
                        <button type="button" className="lnk" onClick={clearAll}>
                          Clear
                        </button>
                      </>
                    )}
                  </span>
                }
              >
                <Card>
                  <List ref={rows}>
                    {st.items.map((it, k) => (
                      <FileRow
                        key={it.key}
                        it={it}
                        spec={spec}
                        locked={st.working}
                        video={peekable ? def.io.in === "video" : undefined}
                        onRemove={() =>
                          use.setState((cur) => ({ items: cur.items.filter((i) => i.key !== it.key), result: null }))
                        }
                        onUp={
                          spec.ordered && k > 0
                            ? () =>
                                use.setState((cur) => {
                                  const items = [...cur.items];
                                  [items[k - 1], items[k]] = [items[k]!, items[k - 1]!];
                                  return { items, result: null };
                                })
                            : undefined
                        }
                      />
                    ))}
                  </List>
                </Card>
                {PC && !st.working && (
                  <button type="button" className="addmore" onClick={pick}>
                    <Icon name="plus" size={20} />
                    <span>
                      Add more {spec.noun[1]} <small>or drop them here</small>
                    </span>
                  </button>
                )}
              </Section>
            </div>
            {options && <div className="ws-side">{options}</div>}
          </>
        )}
      </main>
      {phase === "working" && (
        <ActionBar
          note={
            <p className="note" role="status">
              <b className="num">{spec.verb[0]}</b>
              {PC ? (
                <span className="num" aria-hidden="true">
                  {st.progress ? `${Math.round(st.progress * 100)}%` : ""}
                </span>
              ) : (
                <span>Keep the app open</span>
              )}
            </p>
          }
        >
          <div style={{ flex: 1 }}>
            <div style={{ margin: "0 2px 12px" }}>
              <Progress value={st.progress || 0.04} label={spec.verb[0]} />
            </div>
            <Button grow style={{ width: "100%" }} onClick={() => st.abort?.abort()}>
              Cancel
            </Button>
          </div>
        </ActionBar>
      )}
      {phase === "done" && (
        <ActionBar>
          <div className="donebar">
            <div className="pair">
              {textOnly ? (
                <>
                  {CAN_SHARE && (
                    <Button icon="share" onClick={() => shareText(st.result!.text!, def.name).catch(() => {})}>
                      Share
                    </Button>
                  )}
                  <Button variant="primary" grow onClick={() => copyText(st.result!.text!)}>
                    Copy
                  </Button>
                </>
              ) : outs.length ? (
                <>
                  {CAN_SHARE && (
                    <Button icon="share" onClick={share}>
                      Share
                    </Button>
                  )}
                  {PLATFORM === "windows" && inTauri() && (
                    <Button disabled={saving} onClick={saveAs}>
                      {outs.length === 1 ? "Save as…" : "Save in…"}
                    </Button>
                  )}
                  <Button
                    variant="primary"
                    grow
                    icon="save"
                    title={PC ? "Ctrl + S" : undefined}
                    disabled={saving}
                    onClick={() => save()}
                  >
                    {PC && saving
                      ? "Saving…"
                      : spec.many
                        ? `Save ${(outs[0]?.name.split(".").pop() ?? "file").toUpperCase()}`
                        : outs.length === 1
                          ? "Save copy"
                          : `Save ${plural(spec, outs.length)}`}
                  </Button>
                </>
              ) : null}
            </div>
            <Button className="quiet" onClick={again}>
              Use {shortName(def.name)} again
            </Button>
          </div>
        </ActionBar>
      )}
      {phase === "ready" && (
        <ActionBar
          note={
            <p className="note" role="status">
              <span>
                {loading
                  ? `Reading ${spec.noun[1]}…`
                  : spec.estimate
                    ? st.estimate
                      ? "Estimated"
                      : "Working out the size…"
                    : `${fmtBytes(totalBefore)} in all`}
              </span>
              {spec.estimate && st.estimate && !loading && (
                <b className="num">
                  {fmtBytes(st.estimate.before)} → {fmtBytes(st.estimate.after)} (
                  {fmtPct(st.estimate.before, st.estimate.after)})
                </b>
              )}
            </p>
          }
        >
          <Button
            variant="primary"
            grow
            title={PC ? "Ctrl + Enter" : undefined}
            disabled={loading || !ready.length}
            onClick={() => run(def)}
          >
            {PC ? goWord(def) : spec.verb[1]} ({plural(spec, ready.length)})
          </Button>
        </ActionBar>
      )}
    </>
  );
}

function FileRow({
  it,
  spec,
  locked,
  onRemove,
  onUp,
  video,
}: {
  it: Item;
  spec: FileSpec;
  locked: boolean;
  /** Set when the thumbnail opens the file full screen: whether it is a video. */
  video?: boolean;
  onRemove(): void;
  onUp?: () => void;
}) {
  const thumb =
    it.status === "error" ? (
      <span className="thumb err">
        <Icon name="alert" size={22} />
      </span>
    ) : it.thumb ? (
      <img className="thumb" src={it.thumb} alt="" />
    ) : spec.thumbs ? (
      <span className="thumb skel" aria-hidden="true" />
    ) : (
      <span className="thumb" style={{ display: "grid", placeItems: "center" }}>
        <Icon name="file" size={20} />
      </span>
    );
  let sub: React.ReactNode;
  let trail: React.ReactNode = null;
  const remove = <IconButton icon="x" size={20} label={`Remove ${it.file.name}`} onClick={onRemove} />;
  if (it.status === "loading") sub = <span className="s">Reading…</span>;
  else if (it.status === "error") {
    sub = (
      <span className="s bad" style={{ whiteSpace: "normal" }}>
        {it.error}
      </span>
    );
    if (!locked) trail = remove;
  } else if (it.status === "working")
    sub = (
      <span>
        <span className="s">{spec.verb[0]}</span>
        <span className="bar fileprog" style={{ display: "block" }}>
          <i style={{ transform: "scaleX(0.3)" }} />
        </span>
      </span>
    );
  else if (it.status === "done" && it.out) {
    sub = (
      <span className="s num">
        {fmtBytes(it.file.size)} → {fmtBytes(it.out.size)}
      </span>
    );
    trail = <span className="pct num">{fmtPct(it.file.size, it.out.size)}</span>;
  } else {
    sub = (
      <span className="s num">
        {fmtBytes(it.file.size < 0 ? null : it.file.size)}
        {it.width ? ` · ${it.width} × ${it.height}` : ""}
      </span>
    );
    if (!locked)
      trail = onUp ? (
        <>
          <IconButton icon="up" size={20} label={`Move ${it.file.name} up`} onClick={onUp} />
          {remove}
        </>
      ) : (
        remove
      );
  }
  const [peek, setPeek] = useState(false);
  const canPeek = video !== undefined && it.status !== "error" && it.status !== "loading";
  return (
    <li>
      <div className="row">
        {canPeek ? (
          <button
            type="button"
            className="thumbbtn"
            aria-label={`Look at ${it.file.name}`}
            onClick={() => setPeek(true)}
          >
            {video && !it.thumb ? (
              <span className="thumb" style={{ display: "grid", placeItems: "center" }}>
                <Icon name="film" size={22} />
              </span>
            ) : (
              thumb
            )}
            <span className="thumbzoom" aria-hidden="true">
              <Icon name="zoom" size={14} />
            </span>
          </button>
        ) : (
          thumb
        )}
        {peek && (
          <Suspense>
            <Peek file={it.file} video={!!video} onClose={() => setPeek(false)} />
          </Suspense>
        )}
        <span className="tx">
          <span className="t">{it.file.name}</span>
          {sub}
        </span>
        {trail}
      </div>
    </li>
  );
}

const OUT_ICON: Partial<Record<DropKind, IconName>> = {
  image: "image",
  video: "film",
  audio: "music",
  pdf: "pdf",
  sheet: "data",
  text: "text",
  archive: "zip",
};
/** "Continue with this video" / "these 6 photos". */
const nounOf = (spec: FileSpec, n: number) => (n === 1 ? `this ${spec.noun[0]}` : `these ${n} ${spec.noun[1]}`);
const CAN_SHARE = inTauri() && PLATFORM === "android";

/** "Compress Image to Target Size (20/50/100 KB)" as "Compress Image to Target Size". */
const shortName = (name: string) => name.replace(/\s*\(.*\)\s*$/, "");
