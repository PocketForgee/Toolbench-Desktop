// Options → a fresh result, with Generate again (PHASE-02 step 5).
import { useEffect, useState } from "react";
import { ActionBar } from "../shell/frame";
import { Button, Card, Section } from "../ui/kit";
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

  return (
    <>
      <main className="main screen" style={{ paddingBottom: 200 }}>
        <About def={def} />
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
                : { fontSize: 20, lineHeight: "30px" }
            }
          >
            {out ?? " "}
          </div>
        </Card>
        {out && <Preview boxes={previewOf(def, out, opts)} />}
        {err && (
          <p className="err-inline" role="alert">
            {err}
          </p>
        )}
        {def.options && (
          <Section title="Settings">
            <Options fields={def.options.fields} value={opts} onChange={setOpts} />
          </Section>
        )}
        {out && <SendTo from={def.id} io={def.io.out} value={out} />}
      </main>
      <ActionBar>
        {def.image && out ? (
          <ImageSave def={def} svg={out} />
        ) : (
          <>
            <Button icon="flow" onClick={() => setRound((r) => r + 1)}>
              Again
            </Button>
            {def.save && (
              <Button disabled={!out} onClick={() => out && void saveText(def.save!.name, out, def.save!.mime)}>
                Save
              </Button>
            )}
            <Button variant="primary" grow disabled={!out} onClick={() => out && copyText(out)}>
              Copy
            </Button>
          </>
        )}
      </ActionBar>
    </>
  );
}
