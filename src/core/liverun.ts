// Live results for light tools: 150 ms after the last change, on the main thread for small inputs and in a
// Worker above 1 MB, where a new change terminates the old run (PHASE-03 large-text rule).
import { useEffect, useState } from "react";
import { ToolError, type RunContext, type ToolDef } from "./types";

export const BIG = 1_000_000;
const ctx = (): RunContext => ({
  signal: new AbortController().signal,
  progress: () => {},
  engine: () => Promise.reject(new ToolError("This tool can't run its engine part here.")),
});

function inWorker(id: string, input: unknown, opts: object) {
  const w = new Worker(new URL("../workers/tool.worker.ts", import.meta.url), { type: "module" });
  const done = new Promise<unknown>((resolve, reject) => {
    w.onmessage = (e: MessageEvent<{ ok: boolean; out?: unknown; tool?: boolean; message?: string }>) => {
      w.terminate();
      if (e.data.ok) resolve(e.data.out);
      else reject(e.data.tool ? new ToolError(e.data.message!) : new Error(e.data.message));
    };
    w.onerror = (e) => {
      w.terminate();
      reject(new Error(e.message));
    };
  });
  w.postMessage({ id, input, opts });
  return { done, stop: () => w.terminate() };
}

const size = (v: unknown) => (typeof v === "string" ? v.length : 0);

export function useLiveRun<O>(def: Pick<ToolDef, "id" | "run">, input: unknown, opts: object, key: unknown = 0) {
  const [state, setState] = useState<{ out: O | null; err: unknown; busy: boolean }>({
    out: null,
    err: null,
    busy: false,
  });
  useEffect(() => {
    let live = true;
    let stop = () => {};
    const big = size(input) > BIG;
    const t = setTimeout(
      () => {
        if (big) setState((s) => ({ ...s, busy: true }));
        let p: Promise<unknown>;
        if (big) {
          const job = inWorker(def.id, input, opts);
          stop = job.stop;
          p = job.done;
        } else p = (def.run as (i: unknown, o: object, c: RunContext) => Promise<unknown>)(input, opts, ctx());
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
  return state;
}
