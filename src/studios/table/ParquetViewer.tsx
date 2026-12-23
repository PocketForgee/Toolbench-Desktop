// Parquet Viewer: the engine streams the file's rows into a CSV in the app cache (crates/engine/src/data.rs),
// then the table studio pages through it. The columns and their types are listed above.
import { useState } from "react";
import { pickFiles } from "../../core/files";
import { fmtInt } from "../../core/format";
import type { FileRef } from "../../core/types";
import { ActionBar } from "../../shell/frame";
import { useOpener } from "../../shell/opener";
import { About, errorText, type AnyDef } from "../../templates/common";
import { Button, Card } from "../../ui/kit";
import { cacheRef, dataJob } from "./core";
import Table from "./Table";

type Info = { rows: number; columns: { name: string; type: string }[]; created: string | null };

export default function ParquetViewer({ def }: { def: AnyDef }) {
  const [doc, setDoc] = useState<{ file: FileRef; info: Info } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const open = async () => {
    setErr(null);
    const [f] = await pickFiles([], false);
    if (!f) return;
    if (!/\.(parquet|parq|pq)$/i.test(f.name)) return setErr("Not a Parquet file. Pick a .parquet file.");
    setBusy(true);
    try {
      const r = await dataJob([f], { op: "parquet" });
      const o = r.outputs[0]!;
      setDoc({ file: cacheRef(o.path, o.name), info: JSON.parse(r.text ?? "{}") as Info });
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  useOpener(open);

  return (
    <>
      <main className="main screen">
        <About def={def} hide={!!doc} />
        {err && (
          <p className="err-inline" role="alert">
            {err}
          </p>
        )}
        {busy && <p className="what">Reading the Parquet file…</p>}
        {doc && (
          <Card>
            <p className="what">
              {fmtInt(doc.info.rows)} rows{doc.info.created ? ` · made by ${doc.info.created}` : ""}
            </p>
            <p style={{ margin: "4px 0 0", overflowWrap: "anywhere" }}>
              {doc.info.columns.map((c) => `${c.name} (${c.type})`).join(" · ")}
            </p>
          </Card>
        )}
        {doc && <Table key={doc.file.path} src={doc.file} name={doc.file.name} />}
      </main>
      <ActionBar>
        <Button variant={doc ? "secondary" : "primary"} grow disabled={busy} onClick={() => void open()}>
          {doc ? "Open another file" : "Open a Parquet file"}
        </Button>
      </ActionBar>
    </>
  );
}
