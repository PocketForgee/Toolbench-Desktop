// CSV Studio: open a CSV or TSV of any size (any separator or encoding) and browse, search, filter and sort it.
import { useState } from "react";
import { pickFiles } from "../../core/files";
import type { FileRef } from "../../core/types";
import { ActionBar } from "../../shell/frame";
import { useOpener } from "../../shell/opener";
import { About, type AnyDef } from "../../templates/common";
import { Button } from "../../ui/kit";
import Table from "./Table";

export default function CsvStudio({ def }: { def: AnyDef }) {
  const [file, setFile] = useState<FileRef | null>(null);
  const open = async () => {
    const [f] = await pickFiles(
      [
        "text/csv",
        "text/comma-separated-values",
        "text/tab-separated-values",
        "text/plain",
        "application/octet-stream",
      ],
      false,
    );
    if (f) setFile(f);
  };
  useOpener(open);
  return (
    <>
      <main className="main screen">
        <About def={def} hide={!!file} />
        {file && <Table key={file.uri ?? file.path ?? file.name} src={file} name={file.name} />}
      </main>
      <ActionBar>
        <Button variant={file ? "secondary" : "primary"} grow onClick={() => void open()}>
          {file ? "Open another CSV" : "Open a CSV"}
        </Button>
      </ActionBar>
    </>
  );
}
