// Text in → text or figures out, live as you type (PHASE-02 step 5, PHASE-03 rules):
// paste, Open file or Send to in; Copy, Save, Share or Send to out; 150 ms debounce; a Worker above 1 MB.
import { useId, useState, type CSSProperties } from "react";
import { pickFiles, readTextFile, shareText } from "../core/files";
import { fmtInt } from "../core/format";
import { BIG, useLiveRun } from "../core/liverun";
import { takeHandoff, useHandoff } from "../core/pipeline";
import type { Stat } from "../core/types";
import { ActionBar } from "../shell/frame";
import { useOpener } from "../shell/opener";
import { useUnsaved } from "../shell/unsaved";
import { toast } from "../ui/feedback";
import { Button, Card, ChainLine, Section } from "../ui/kit";
import { byId, PLATFORM } from "../core/catalog";
import {
  About,
  copyText,
  errorText,
  ImageSave,
  Options,
  Preview,
  previewOf,
  saveText,
  SendTo,
  type AnyDef,
} from "./common";

/** Share sheets travel through a binder transaction (about 1 MB); keep well under it. */
const SHARE_MAX = 400_000;
/** Longer results are shown cut; Copy, Save and Send to still get all of it. */
const SHOW_MAX = 200_000;

/** Text sent by another tool. On Windows files can wait too: those are left for useOpener, which reads them. */
const takeText = (id: string) =>
  PLATFORM === "windows" && Array.isArray(useHandoff.getState().pending?.value) ? null : takeHandoff(id);

export function TextTransform({ def }: { def: AnyDef }) {
  const id = useId();
  const [h] = useState(() => takeText(def.id));
  const [text, setText] = useState(() => (typeof h?.value === "string" ? h.value : ""));
  const [from, setFrom] = useState(h?.from ? byId.get(h.from)?.name : undefined);
  const [opts, setOpts] = useState(def.options?.defaults ?? {});
  // Online tools run only on a tap: `sent` is what was sent, and a new tap is a new run.
  const [sent, setSent] = useState<{ text: string; opts: object; n: number } | null>(null);
  const manual = !!def.action;
  const { out, err, busy } = useLiveRun<string | Stat[]>(
    def,
    manual ? sent?.text : text,
    manual ? (sent?.opts ?? opts) : opts,
    sent?.n ?? 0,
  );
  const go = () => setSent((s) => ({ text, opts, n: (s?.n ?? 0) + 1 }));
  const isText = typeof out === "string";
  const hasText = isText && out !== "";

  // Typed text asks only before a file replaces it.
  const { kept, free } = useUnsaved(text, !!text.trim(), false);
  const open = async () => {
    const [f] = await pickFiles(
      ["text/*", "application/json", "application/xml", "application/javascript", ...(def.opens ?? [])],
      false,
    );
    if (!f || !(await free())) return;
    try {
      const t = await readTextFile(f);
      setText(t);
      kept(t);
      setFrom(f.name);
    } catch (e) {
      toast("Couldn't open the file", errorText(e));
    }
  };
  useOpener(open);
  const share = async () => {
    if (!isText) return;
    if (out.length > SHARE_MAX) return toast("Too long to share as text", "Save it as a file instead");
    try {
      await shareText(out, def.name);
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) toast("Couldn't share", errorText(e));
    }
  };

  return (
    <>
      <main className="main screen" style={{ paddingBottom: hasText ? 200 : undefined }}>
        <About def={def} />
        {from && <ChainLine from={from} what={`${fmtInt(text.length)} characters`} />}
        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", margin: "0 4px 8px" }}>
          <label htmlFor={id} style={{ fontWeight: 500 }}>
            Text
          </label>
          <span style={{ display: "flex", gap: 16 }}>
            <button type="button" className="lnk" onClick={open}>
              Open file
            </button>
            {text && (
              <button
                type="button"
                className="lnk"
                onClick={() => {
                  setText("");
                  setFrom(undefined);
                }}
              >
                Clear
              </button>
            )}
          </span>
        </div>
        <textarea
          id={id}
          className="field"
          autoComplete={def.secret ? "off" : undefined}
          style={def.secret ? ({ WebkitTextSecurity: "disc", minHeight: 64 } as CSSProperties) : undefined}
          placeholder={def.secret ? "Type it here" : "Type or paste text"}
          value={text}
          onChange={(e) => setText(e.target.value)}
          spellCheck={false}
          aria-invalid={!!err}
          aria-describedby={err ? `${id}-err` : undefined}
        />
        {err != null && (
          <p className="err-inline" role="alert" id={`${id}-err`}>
            {errorText(err)}
          </p>
        )}
        {busy && (
          <p className="err-inline" role="status" style={{ color: "var(--ink2)" }}>
            {manual ? "Waiting for the answer…" : `Working on ${fmtInt(text.length)} characters…`}
          </p>
        )}
        {def.options && (
          <Section title="Options">
            <Options fields={def.options.fields} value={opts} onChange={setOpts} />
          </Section>
        )}
        <div className="ws-side ws-even" data-empty="The result shows here">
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
          {hasText && !busy && (
            <>
              <Section
                title="Result"
                right={def.image ? undefined : <small className="num">{fmtInt(out.length)} characters</small>}
              >
                {!def.image && (
                  <Card>
                    <div className="out" role="status" aria-live={out.length > BIG ? "off" : "polite"}>
                      {out.length > SHOW_MAX ? out.slice(0, SHOW_MAX) + "\n…" : out}
                    </div>
                  </Card>
                )}
              </Section>
              <Preview boxes={previewOf(def, out, opts, text)} />
              <SendTo from={def.id} io={def.io.out} value={out} />
            </>
          )}
        </div>
      </main>
      {manual && !hasText && (
        <ActionBar>
          <Button variant="primary" grow disabled={!text.trim() || busy} onClick={go}>
            {def.action}
          </Button>
        </ActionBar>
      )}
      {hasText && def.image && (
        <ActionBar>
          <ImageSave def={def} svg={out} />
        </ActionBar>
      )}
      {hasText && !def.image && (
        <ActionBar>
          {manual && (
            <Button disabled={!text.trim() || busy} onClick={go}>
              {def.action}
            </Button>
          )}
          <Button icon="save" onClick={() => saveText(def.saveName?.(out) ?? `${def.id}.txt`, out)}>
            Save
          </Button>
          {!manual && PLATFORM === "android" && (
            <Button icon="send" onClick={share}>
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
