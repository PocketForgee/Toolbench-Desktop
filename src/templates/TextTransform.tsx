// Text in → text or figures out, live as you type (PHASE-02 step 5).
import { useDeferredValue, useEffect, useId, useState } from "react";
import { takeHandoff } from "../core/pipeline";
import type { Stat } from "../core/types";
import { ActionBar } from "../shell/frame";
import { Button, Card, Section } from "../ui/kit";
import { About, copyText, errorText, lightCtx, Options, saveText, SendTo, type AnyDef } from "./common";

export function TextTransform({ def }: { def: AnyDef }) {
  const id = useId();
  const [text, setText] = useState(() => {
    const h = takeHandoff(def.id);
    return typeof h?.value === "string" ? h.value : "";
  });
  const [opts, setOpts] = useState(def.options?.defaults ?? {});
  const [out, setOut] = useState<string | Stat[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const input = useDeferredValue(text);

  useEffect(() => {
    let live = true;
    def.run(input, opts, lightCtx()).then(
      (o: string | Stat[]) => live && (setOut(o), setErr(null)),
      (e: unknown) => live && (setOut(null), setErr(errorText(e))),
    );
    return () => {
      live = false;
    };
  }, [def, input, opts]);

  const isText = typeof out === "string";
  return (
    <>
      <main className="main screen" style={{ paddingBottom: isText && out ? 200 : undefined }}>
        <About def={def} />
        <label htmlFor={id} className="vh">
          Text
        </label>
        <textarea
          id={id}
          className="field"
          placeholder="Type or paste text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          spellCheck={false}
        />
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
        {Array.isArray(out) && (
          <Section title="Result">
            <div className="stats" role="status" aria-live="polite">
              {out.map((s) => (
                <div key={s.label}>
                  <b>{s.value}</b>
                  <span>{s.label}</span>
                </div>
              ))}
            </div>
          </Section>
        )}
        {isText && out && (
          <>
            <Section title="Result">
              <Card>
                <div className="out" role="status" aria-live="polite">
                  {out}
                </div>
              </Card>
            </Section>
            <SendTo from={def.id} io={def.io.out} value={out} />
          </>
        )}
      </main>
      {isText && out && (
        <ActionBar>
          <Button onClick={() => saveText(`${def.id}.txt`, out)} icon="save">
            Save
          </Button>
          <Button variant="primary" grow onClick={() => copyText(out)}>
            Copy
          </Button>
        </ActionBar>
      )}
    </>
  );
}
