// Live results for light tools: 150 ms after the last change, on the main thread for small inputs and in a
// Worker above 1 MB, where a new change terminates the old run (PHASE-03 large-text rule).
import { useEffect, useState } from "react";
import { ToolError, type RunContext, type ToolDef } from "./types";

export const BIG = 1_000_000;
/** A worker run longer than this is stopped: almost always a regex backtracking without end. */
const LIMIT_MS = 4000;
const ctx = (): RunContext => ({
  signal: new AbortController().signal,
  progress: () => {},
  engine: () => Promise.reject(new ToolError("This tool can't run its engine part here.")),
});

/** Runs a light tool off the main thread, stopped after LIMIT_MS; `here` runs it on this one when it has no worker. */
export function inWorker(id: string, input: unknown, opts: object, here: () => Promise<unknown>) {
  const w = new Worker(new URL("../workers/tool.worker.ts", import.meta.url), { type: "module" });
  let timer = 0;
  const done = new Promise<unknown>((resolve, reject) => {
    timer = window.setTimeout(() => {
      w.terminate();
      reject(
        new ToolError(
          "This took over 4 seconds and was stopped. A pattern like (a+)+ can run for ever; try a simpler one.",
        ),
      );
    }, LIMIT_MS);
    w.onmessage = (
      e: MessageEvent<{ ok: boolean; out?: unknown; tool?: boolean; message?: string; missing?: boolean }>,
    ) => {
      w.terminate();
      clearTimeout(timer);
      if (e.data.missing) here().then(resolve, reject);
      else if (e.data.ok) resolve(e.data.out);
      else reject(e.data.tool ? new ToolError(e.data.message!) : new Error(e.data.message));
    };
    w.onerror = (e) => {
      w.terminate();
      clearTimeout(timer);
      reject(new Error(e.message));
    };
  });
  w.postMessage({ id, input, opts });
  return {
    done,
    stop: () => {
      clearTimeout(timer);
      w.terminate();
    },
  };
}

const size = (v: unknown) => (typeof v === "string" ? v.length : 0);

export function useLiveRun<O>(
  def: Pick<ToolDef, "id" | "run" | "worker" | "action">,
  input: unknown,
  opts: object,
  key: unknown = 0,
) {
  const [state, setState] = useState<{ out: O | null; err: unknown; busy: boolean }>({
    out: null,
    err: null,
    busy: false,
  });
  useEffect(() => {
    // Online tools pass undefined until the user taps their button.
    if (input === undefined) return;
    let live = true;
    let stop = () => {};
    const big = size(input) > BIG || def.worker === true;
    const t = setTimeout(
      () => {
        if (size(input) > BIG || def.action) setState((s) => ({ ...s, busy: true }));
        const here = () => (def.run as (i: unknown, o: object, c: RunContext) => Promise<unknown>)(input, opts, ctx());
        let p: Promise<unknown>;
        if (big) {
          const job = inWorker(def.id, input, opts, here);
          stop = job.stop;
          p = job.done;
        } else p = here();
        p.then(
          (out) => live && setState({ out: out as O, err: null, busy: false }),
          (err: unknown) => live && setState({ out: null, err, busy: false }),
        );
      },
      size(input) ? 150 : 0,
    );
    return () => {
      live = false;
      clearTimeout(t);
      stop();
    };
  }, [def, input, opts, key]);
  // A manual (online) run shows its result only while busy is false.
  return state;
}
