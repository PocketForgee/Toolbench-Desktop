// Options → a fresh result, with Generate again (PHASE-02 step 5).
import { useEffect, useState } from "react";
import { saveFiles } from "../core/files";
import { runJob } from "../core/jobs";
import { ActionBar } from "../shell/frame";
import { Button, Card, Section } from "../ui/kit";
import { PC } from "../ui/motion";
import {
  About,
  copyText,
  errorText,
  ImageSave,
  lightCtx,
  Options,
  Preview,
  previewOf,
  saveText,
  SendTo,
  type AnyDef,
} from "./common";

export function Generator({ def }: { def: AnyDef }) {
  const [opts, setOpts] = useState(def.options?.defaults ?? {});
  const [round, setRound] = useState(0);
  const [out, setOut] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  /** Document generators: the engine lays the pages out and writes one PDF per document. */
  const savePdf = async () => {
    if (!out || !def.pdf) return;
    setBusy(true);
    try {
      const docs = def.pdf(out, opts);
      const r = await runJob("doc-pdf", { files: [] }, { docs }, new AbortController().signal);
      if (r.errors.length) throw new Error(r.errors[0]![1]);
      await saveFiles(r.outputs);
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const pdfButton = def.pdf && (
    <Button variant="primary" grow disabled={!out || busy} onClick={() => void savePdf()}>
      {busy ? "Making PDF…" : "Save PDF"}
    </Button>
  );

  useEffect(() => {
    let live = true;
    def.run(null, opts, lightCtx()).then(
      (o: string) => live && (setOut(o), setErr(null)),
      (e: unknown) => live && (setOut(null), setErr(errorText(e))),
    );
    return () => {
      live = false;
    };
  }, [def, opts, round]);

  const result = (
    <>
      <Card>
        <div
          hidden={!!def.image}
          className="out mono"
          role="status"
          aria-live="polite"
          // Short results (a PIN, one UUID) read large; keys and JSON need the normal size.
          style={
            out && out.length > 120
              ? { fontSize: 13, lineHeight: "20px", wordBreak: "break-all" }
              : PC
                ? undefined
                : { fontSize: 20, lineHeight: "30px" }
          }
        >
          {out ?? " "}
        </div>
      </Card>
      {out && <Preview boxes={previewOf(def, out, opts)} />}
    </>
  );

  return (
    <>
      <main className="main screen">
        <About def={def} />
        {PC ? <div className="gen">{result}</div> : result}
        {err && (
          <p className="err-inline" role="alert">
            {err}
          </p>
        )}
        <div className="ws-lead">
          {def.options && (
            <Section title="Options">
              <Options fields={def.options.fields} value={opts} onChange={setOpts} />
            </Section>
          )}
        </div>
        {out && <SendTo from={def.id} io={def.io.out} value={out} />}
      </main>
      <ActionBar>
        {def.image && out ? (
          <>
            <ImageSave def={def} svg={out} quiet={!!def.pdf} />
            {pdfButton}
          </>
        ) : (
          <>
            <Button icon={PC ? "dice" : "flow"} onClick={() => setRound((r) => r + 1)}>
              Again
            </Button>
            {def.save && (
              <Button disabled={!out} onClick={() => out && void saveText(def.save!.name, out, def.save!.mime)}>
                Save
              </Button>
            )}
            {pdfButton ?? (
              <Button variant="primary" grow disabled={!out} onClick={() => out && copyText(out)}>
                Copy
              </Button>
            )}
          </>
        )}
      </ActionBar>
    </>
  );
}
