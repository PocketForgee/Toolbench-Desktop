// Excel Viewer: each sheet of an XLSX, XLS or ODS becomes a CSV in the app cache, shown in the table studio.
import { useState } from "react";
import { pickFiles } from "../../core/files";
import { fmtInt } from "../../core/format";
import type { FileRef } from "../../core/types";
import { ActionBar } from "../../shell/frame";
import { useOpener } from "../../shell/opener";
import { About, errorText, type AnyDef } from "../../templates/common";
import { Button, Chips } from "../../ui/kit";
import { cacheRef, dataJob } from "./core";
import Table from "./Table";

type Sheet = { name: string; rows: number; cols: number; file: FileRef };

export default function ExcelViewer({ def }: { def: AnyDef }) {
  const [book, setBook] = useState<{ name: string; sheets: Sheet[] } | null>(null);
  const [at, setAt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const open = async () => {
    setErr(null);
    const [f] = await pickFiles([], false);
    if (!f) return;
    if (!/\.(xlsx|xlsm|xls|xlsb|ods)$/i.test(f.name)) return setErr("Not a spreadsheet. Pick XLSX, XLS or ODS.");
    setBusy(true);
    try {
      const r = await dataJob([f], { op: "excelInfo" });
      const list = JSON.parse(r.text ?? "[]") as { name: string; rows: number; cols: number }[];
      setBook({
        name: f.name,
        sheets: list.map((s, i) => ({ ...s, file: cacheRef(r.outputs[i]!.path, r.outputs[i]!.name) })),
      });
      setAt(0);
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  useOpener(open);

  const sheet = book?.sheets[at];
  return (
    <>
      <main className="main screen">
        <About def={def} hide={!!book} />
        {err && (
          <p className="err-inline" role="alert">
            {err}
          </p>
        )}
        {busy && <p className="what">Reading the workbook…</p>}
        {book && book.sheets.length > 1 && (
          <Chips<number>
            value={at}
            onChange={setAt}
            choices={book.sheets.map((s, i): [number, string] => [i, `${s.name} (${fmtInt(Math.max(0, s.rows - 1))})`])}
          />
        )}
        {sheet &&
          (sheet.rows ? (
            <Table key={sheet.file.path} src={sheet.file} name={sheet.file.name} />
          ) : (
            <p className="what">This sheet is empty.</p>
          ))}
      </main>
      <ActionBar>
        <Button variant={book ? "secondary" : "primary"} grow disabled={busy} onClick={() => void open()}>
          {book ? "Open another workbook" : "Open a workbook"}
        </Button>
      </ActionBar>
    </>
  );
}
