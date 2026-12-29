// Disk Space Analyzer, Large File Finder and Empty Folder Finder: one folder walk (engine::fsx::scan),
// three views of it. Symlinks and junctions are not followed; folders Windows won't open are counted.
import { invoke } from "@tauri-apps/api/core";
import { useState } from "react";
import { fmtBytes, fmtInt } from "../../core/format";
import { useFolderOpener } from "../../shell/opener";
import { Ready, copyText, errorText, type AnyDef } from "../../templates/common";
import { confirmBox, toast } from "../../ui/feedback";
import { Button, Card, Empty, Section, Segmented } from "../../ui/kit";
import { cancelWalk, pickFolder, relTo, reveal, useWalkCount } from "./desk";

type Dir = { name: string; path: string; size: number; files: number; own: number; more: number; kids: Dir[] };
type Hit = { size: number; path: string; modified: number };
type Scan = { root: Dir; largest: Hit[]; empty: string[]; skipped: number };

const MIN: [number, string][] = [
  [0, "All"],
  [10, "10 MB+"],
  [100, "100 MB+"],
  [1024, "1 GB+"],
];

export default function Scanner({ def }: { def: AnyDef }) {
  const view = def.id === "large-file-finder" ? "large" : def.id === "empty-folder-finder" ? "empty" : "tree";
  const [root, setRoot] = useState<string | null>(null);
  const [scan, setScan] = useState<Scan | null>(null);
  const [trail, setTrail] = useState<Dir[]>([]);
  const [min, setMin] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const seen = useWalkCount(busy);

  const run = async (dir: string) => {
    setErr(null);
    setBusy(true);
    try {
      const s = await invoke<Scan>("fs_scan", { root: dir });
      setScan(s);
      setTrail([s.root]);
    } catch (e) {
      const t = errorText(e);
      if (t !== "Cancelled") setErr(t);
    } finally {
      setBusy(false);
    }
  };
  const open = async (d: string) => {
    setRoot(d);
    setScan(null);
    await run(d);
  };
  const choose = async () => {
    try {
      const d = await pickFolder();
      if (d) await open(d);
    } catch (e) {
      setErr(errorText(e));
    }
  };
  useFolderOpener(([d]) => !busy && d && void open(d));

  const here = trail[trail.length - 1];
  const big = scan?.largest.filter((h) => h.size >= min * 1024 * 1024) ?? [];

  const removeEmpty = async () => {
    if (!scan || !root) return;
    const n = scan.empty.length;
    const ok = await confirmBox(
      `Remove ${n} empty folder${n === 1 ? "" : "s"}?`,
      "Only folders with no files anywhere inside are removed. A folder that gained a file since the scan is kept.",
      "Remove",
    );
    if (!ok) return;
    try {
      const gone = await invoke<number>("fs_remove_empty", { paths: scan.empty });
      toast(`Removed ${gone} empty folder${gone === 1 ? "" : "s"}`);
      await run(root);
    } catch (e) {
      setErr(errorText(e));
    }
  };

  return (
    <main className="main screen" style={{ paddingBottom: 120 }}>
      <Ready
        def={def}
        when={!root && !busy && !err}
        title="Choose a folder to look through"
        button="Choose a folder or drive"
        onPick={() => void choose()}
      >
        <Card>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <Button variant="primary" disabled={busy} onClick={() => void choose()}>
              {root ? "Choose another folder" : "Choose a folder or drive"}
            </Button>
            {root && !busy && <Button onClick={() => void run(root)}>Scan again</Button>}
            {busy && <Button onClick={() => void cancelWalk()}>Cancel</Button>}
          </div>
          {root && <p style={{ margin: "8px 0 0", overflowWrap: "anywhere" }}>{root}</p>}
          {busy && (
            <p className="what" aria-live="polite" style={{ margin: "4px 0 0" }}>
              Scanning… {fmtInt(seen)} items so far
            </p>
          )}
          {scan && !busy && (
            <p className="what" style={{ margin: "4px 0 0" }}>
              {fmtBytes(scan.root.size)} in {fmtInt(scan.root.files)} files
              {scan.skipped ? ` · ${fmtInt(scan.skipped)} items Windows wouldn't let us read` : ""}
            </p>
          )}
          {err && (
            <p className="err-inline" role="alert">
              {err}
            </p>
          )}
        </Card>
      </Ready>

      {scan && !busy && view === "tree" && here && (
        <Section title={here.name}>
          {trail.length > 1 && (
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 8 }}>
              {trail.map((d, i) => (
                <Button key={d.path} disabled={i === trail.length - 1} onClick={() => setTrail(trail.slice(0, i + 1))}>
                  {i === 0 ? "Top" : d.name}
                </Button>
              ))}
            </div>
          )}
          {[
            ...here.kids.map((k) => ({ label: k.name, size: k.size, files: k.files, dir: k as Dir | null })),
            ...(here.own ? [{ label: "Files in this folder", size: here.own, files: -1, dir: null }] : []),
            ...(here.more ? [{ label: "Smaller folders", size: here.more, files: -1, dir: null }] : []),
          ].map((r) => (
            <div key={r.label} style={{ marginBottom: 10 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                {r.dir && r.dir.kids.length ? (
                  <Button onClick={() => setTrail([...trail, r.dir!])}>{r.label} ›</Button>
                ) : (
                  <span>{r.label}</span>
                )}
                <span className="num">
                  {fmtBytes(r.size)} · {here.size ? Math.round((r.size / here.size) * 100) : 0}%
                </span>
              </div>
              <div className="bar" aria-hidden>
                <i style={{ transform: `scaleX(${here.size ? Math.max(0.005, r.size / here.size) : 0})` }} />
              </div>
              {r.dir && (
                <div style={{ display: "flex", gap: 6, marginTop: 4 }}>
                  <span className="what">{fmtInt(r.files)} files</span>
                  <Button onClick={() => void reveal(r.dir!.path)}>Show in Explorer</Button>
                </div>
              )}
            </div>
          ))}
        </Section>
      )}

      {scan && !busy && view === "large" && (
        <Section title={`Largest files (${fmtInt(big.length)})`}>
          <Segmented label="Smallest size" value={min} choices={MIN} onChange={(v) => setMin(Number(v))} />
          {big.length === 0 ? (
            <Empty title="No files that big here" />
          ) : (
            big.slice(0, 300).map((h) => (
              <div key={h.path} style={{ margin: "10px 0" }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                  <span style={{ overflowWrap: "anywhere" }}>{relTo(root ?? "", h.path)}</span>
                  <span className="num">{fmtBytes(h.size)}</span>
                </div>
                <div style={{ display: "flex", gap: 6, alignItems: "center", marginTop: 4 }}>
                  <span className="what">Changed {new Date(h.modified * 1000).toLocaleDateString()}</span>
                  <Button onClick={() => void reveal(h.path)}>Show in Explorer</Button>
                  <Button onClick={() => void copyText(h.path)}>Copy path</Button>
                </div>
              </div>
            ))
          )}
          <p className="what">
            The 500 largest files are kept. Delete them in Explorer, so they go to the Recycle Bin.
          </p>
        </Section>
      )}

      {scan && !busy && view === "empty" && (
        <Section
          title={`Empty folders (${fmtInt(scan.empty.length)})`}
          right={
            scan.empty.length > 0 && (
              <Button variant="primary" onClick={() => void removeEmpty()}>
                Remove all
              </Button>
            )
          }
        >
          {scan.empty.length === 0 ? (
            <Empty title="No empty folders here" />
          ) : (
            scan.empty.map((p) => (
              <div key={p} style={{ display: "flex", justifyContent: "space-between", gap: 8, margin: "6px 0" }}>
                <span style={{ overflowWrap: "anywhere" }}>{relTo(root ?? "", p)}</span>
                <Button onClick={() => void reveal(p)}>Show</Button>
              </div>
            ))
          )}
          <p className="what">
            A folder counts as empty when nothing but other empty folders is inside it. Hidden files count as files.
          </p>
        </Section>
      )}
    </main>
  );
}
