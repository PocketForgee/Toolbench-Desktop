// One file in → text or figures out, read in the web view (hex dump, checksums, photo details, glyphs).
// The tool reads the file in pieces through ByteFile, so big files stream; long reads show progress.
import { useEffect, useState } from "react";
import { PLATFORM } from "../core/catalog";
import { byteFile, pickFiles, shareText, type PickedFile } from "../core/files";
import { fmtBytes } from "../core/format";
import type { ByteFile, Stat } from "../core/types";
import { ActionBar } from "../shell/frame";
import { useOpener } from "../shell/opener";
import { toast } from "../ui/feedback";
import { Button, Card, DropArea, dropKind, Progress, Section } from "../ui/kit";
import { PC } from "../ui/motion";
import { FileFace, Start } from "../ui/pcStart";
import {
  About,
  copyText,
  errorText,
  lightCtx,
  Options,
  Preview,
  previewOf,
  saveText,
  SendTo,
  type AnyDef,
} from "./common";

const SHOW_MAX = 200_000;

export function Inspect({ def }: { def: AnyDef }) {
  const spec = def.inspect!;
  const [file, setFile] = useState<ByteFile | null>(null);
  const [picked, setPicked] = useState<PickedFile | null>(null);
  const [opts, setOpts] = useState(def.options?.defaults ?? {});
  const [state, setState] = useState<{ out: string | Stat[] | null; err: unknown; progress: number | null }>({
    out: null,
    err: null,
    progress: null,
  });

  useEffect(() => {
    if (!file) return;
    const abort = new AbortController();
    const t = setTimeout(() => {
      setState({ out: null, err: null, progress: null });
      const ctx = { ...lightCtx(abort.signal), progress: (p: number) => setState((s) => ({ ...s, progress: p })) };
      (def.run(file, opts, ctx) as Promise<string | Stat[]>).then(
        (out) => !abort.signal.aborted && setState({ out, err: null, progress: null }),
        (err: unknown) => !abort.signal.aborted && setState({ out: null, err, progress: null }),
      );
    }, 120);
    return () => {
      clearTimeout(t);
      abort.abort();
    };
  }, [def, file, opts]);

  const pick = async () => {
    const [f] = await pickFiles(spec.accept, false, spec.exts);
    if (!f) return;
    const ext = (f.name.split(".").pop() ?? "").toLowerCase();
    if (spec.exts.length && !spec.exts.includes(ext)) return toast("Can't read that file", spec.hint);
    setPicked(f);
    setFile(byteFile(f));
  };
  useOpener(pick);

  const { out, err, progress } = state;
  const isText = typeof out === "string" && out !== "";
  if (!file)
    return PC ? (
      <main className="main screen">
        <Start def={def} title="Open a file" note="read here, never uploaded" button="Choose a file" onPick={pick} />
      </main>
    ) : (
      <main className="main screen">
        <About def={def} />
        <DropArea
          compact
          art={dropKind(def.io.in, spec.exts)}
          title="Pick a file"
          text={spec.hint}
          note="read on this phone, never uploaded"
        >
          <Button variant="primary" icon="plus" onClick={pick}>
            Choose a file
          </Button>
        </DropArea>
      </main>
    );

  return (
    <>
      <main className="main screen" style={{ paddingBottom: isText ? 200 : undefined }}>
        <About def={def} />
        <Card>
          {PC && picked && <FileFace f={picked} />}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
            <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>
              <b style={{ fontWeight: 500 }}>{file.name}</b>
              <br />
              <small className="num">{fmtBytes(file.size)}</small>
            </span>
            <button type="button" className="lnk" onClick={pick}>
              Pick another
            </button>
          </div>
        </Card>
        {progress != null && <Progress value={progress} label="Reading the file" />}
        {err != null && (
          <p className="err-inline" role="alert">
            {errorText(err)}
          </p>
        )}
        {def.options && (
          <Section title="Options">
            <Options fields={def.options.fields} value={opts} onChange={setOpts} />
          </Section>
        )}
        <div className="ws-side ws-even">
          {Array.isArray(out) && (
            <Section title="Result">
              <div className="stats" role="status" aria-live="polite">
                {out.map((s) => (
                  <button
                    type="button"
                    key={s.label}
                    onClick={() => copyText(s.value)}
                    aria-label={`${s.label}: ${s.value}. Tap to copy`}
                  >
                    <b>{s.value}</b>
                    <span>{s.label}</span>
                  </button>
                ))}
              </div>
            </Section>
          )}
          {isText && (
            <Section title="Result">
              <Card>
                <div className="out" role="status" aria-live="polite">
                  {out.length > SHOW_MAX ? out.slice(0, SHOW_MAX) + "\n…" : out}
                </div>
              </Card>
            </Section>
          )}
          {out != null && <Preview boxes={previewOf(def, out, opts, file)} />}
          {isText && <SendTo from={def.id} io={def.io.out} value={out} />}
        </div>
      </main>
      {isText && (
        <ActionBar>
          <Button icon="save" onClick={() => saveText(`${def.id}.txt`, out)}>
            Save
          </Button>
          {PLATFORM === "android" && (
            <Button
              icon="send"
              onClick={() =>
                shareText(out.slice(0, 400_000), def.name).catch((e: unknown) => toast("Couldn't share", errorText(e)))
              }
            >
              Share
            </Button>
          )}
          <Button variant="primary" grow onClick={() => copyText(out)}>
            Copy
          </Button>
        </ActionBar>
      )}
    </>
  );
}
