// Folder Compare: which files are only on one side, which differ, how many match (engine::fsx::compare).
import { invoke } from "@tauri-apps/api/core";
import { useState } from "react";
import { fmtBytes, fmtInt } from "../../core/format";
import { useFolderOpener } from "../../shell/opener";
import { About, copyText, errorText, type AnyDef } from "../../templates/common";
import { Button, Card, Empty, Section } from "../../ui/kit";
import { baseName, cancelWalk, pickFolder, useWalkCount } from "./desk";

type Changed = { path: string; a: number; b: number; a_time: number; b_time: number };
type Diff = { only_a: string[]; only_b: string[]; changed: Changed[]; same: number; skipped: number };

const LIMIT = 500;
const day = (s: number) => new Date(s * 1000).toLocaleString();

export default function FolderCompare({ def }: { def: AnyDef }) {
  const [a, setA] = useState<string | null>(null);
  const [b, setB] = useState<string | null>(null);
  const [content, setContent] = useState(false);
  const [diff, setDiff] = useState<Diff | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const seen = useWalkCount(busy);

  const pick = async (set: (p: string) => void) => {
    try {
      const d = await pickFolder();
      if (d) {
        set(d);
        setDiff(null);
      }
    } catch (e) {
      setErr(errorText(e));
    }
  };
  // Two folders fill both sides; one fills the side that is still empty, or starts over.
  useFolderOpener(([one, two]) => {
    if (busy || !one) return;
    setDiff(null);
    if (two || !a || b) {
      setA(one);
      setB(two ?? null);
    } else setB(one);
  });
  const run = async () => {
    if (!a || !b) return;
    setErr(null);
    setBusy(true);
    try {
      setDiff(await invoke<Diff>("fs_compare", { a, b, content }));
    } catch (e) {
      const t = errorText(e);
      if (t !== "Cancelled") setErr(t);
    } finally {
      setBusy(false);
    }
  };

  const list = (title: string, items: string[]) => (
    <Section
      title={`${title} (${fmtInt(items.length)})`}
      right={items.length > 0 && <Button onClick={() => void copyText(items.join("\n"))}>Copy list</Button>}
    >
      {items.length === 0 ? (
        <Empty title="None" />
      ) : (
        items.slice(0, LIMIT).map((p) => (
          <p key={p} style={{ margin: "0 0 4px", overflowWrap: "anywhere" }}>
            {p}
          </p>
        ))
      )}
      {items.length > LIMIT && <p className="what">Showing {LIMIT}; Copy list has them all.</p>}
    </Section>
  );

  return (
    <main className="main screen" style={{ paddingBottom: 120 }}>
      <About def={def} />
      <Card>
        <div className="two-folders" style={{ display: "grid", gap: 8 }}>
          <Button icon="folder" disabled={busy} onClick={() => void pick(setA)}>
            {a ? `A: ${a}` : "Choose folder A"}
          </Button>
          <Button icon="folder" disabled={busy} onClick={() => void pick(setB)}>
            {b ? `B: ${b}` : "Choose folder B"}
          </Button>
        </div>
        <label className="lf inline" style={{ marginTop: 8 }}>
          <input type="checkbox" checked={content} onChange={(e) => setContent(e.target.checked)} />
          <span>Compare contents byte by byte (slower; otherwise size and modified time)</span>
        </label>
        <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
          <Button variant="primary" disabled={!a || !b || busy} onClick={() => void run()}>
            Compare
          </Button>
          {busy && <Button onClick={() => void cancelWalk()}>Cancel</Button>}
        </div>
        {busy && (
          <p className="what" aria-live="polite">
            Comparing… {fmtInt(seen)} files read
          </p>
        )}
        {err && (
          <p className="err-inline" role="alert">
            {err}
          </p>
        )}
      </Card>
      {diff && !busy && a && b && (
        <>
          <Card>
            <p style={{ margin: 0 }}>
              {fmtInt(diff.same)} the same · {fmtInt(diff.changed.length)} different · {fmtInt(diff.only_a.length)} only
              in {baseName(a)} · {fmtInt(diff.only_b.length)} only in {baseName(b)}
            </p>
            {diff.skipped > 0 && (
              <p className="what" style={{ margin: "4px 0 0" }}>
                {fmtInt(diff.skipped)} folders couldn't be read.
              </p>
            )}
          </Card>
          <Section title={`Different (${fmtInt(diff.changed.length)})`}>
            {diff.changed.length === 0 ? (
              <Empty title="None" />
            ) : (
              diff.changed.slice(0, LIMIT).map((c) => (
                <div key={c.path} style={{ margin: "0 0 8px" }}>
                  <p style={{ margin: 0, overflowWrap: "anywhere" }}>{c.path}</p>
                  <p className="what" style={{ margin: 0 }}>
                    A {fmtBytes(c.a)}, {day(c.a_time)} · B {fmtBytes(c.b)}, {day(c.b_time)}
                    {c.a_time !== c.b_time ? ` · newer in ${c.a_time > c.b_time ? "A" : "B"}` : ""}
                  </p>
                </div>
              ))
            )}
          </Section>
          {list(`Only in ${baseName(a)}`, diff.only_a)}
          {list(`Only in ${baseName(b)}`, diff.only_b)}
        </>
      )}
    </main>
  );
}
