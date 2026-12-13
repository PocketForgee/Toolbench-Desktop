// Notes (Markdown, local): one document per note, saved as you type, with a preview and .md export.
import { useState } from "react";
import { ActionBar } from "../../shell/frame";
import { saveText, type AnyDef } from "../../templates/common";
import { toast } from "../../ui/feedback";
import { Button, Segmented } from "../../ui/kit";
import { DocBar, DocStudio, type EditorProps } from "../kit/DocStudio";
import { fileName } from "../kit/export";
import { MdView } from "../kit/MdView";
import type { DocSpec } from "../kit/useDoc";

export type Note = { title: string; body: string };

export const noteTitle = (d: Note) =>
  d.title.trim() ||
  (d.body
    .split("\n")
    .find((l) => l.trim())
    ?.replace(/^#+\s*/, "")
    .slice(0, 60) ??
    "");

const SPEC: DocSpec<Note> = {
  tool: "notes-markdown-local",
  schema: 1,
  blank: () => ({ title: "", body: "" }),
  title: noteTitle,
};

export const words = (s: string) => (s.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? []).length;

function Editor({ api, close }: EditorProps<Note>) {
  const [view, setView] = useState<"write" | "preview">("write");
  const d = api.doc;
  return (
    <>
      <main className="main screen" style={{ paddingBottom: 160 }}>
        <DocBar api={api} close={close} />
        <input
          className="field"
          aria-label="Title"
          placeholder="Title"
          value={d.title}
          onChange={(e) => api.set({ ...d, title: e.target.value }, "title")}
          style={{ fontWeight: 600, marginBottom: 8 }}
        />
        <Segmented<"write" | "preview">
          label="Show"
          value={view}
          choices={[
            ["write", "Write"],
            ["preview", "Preview"],
          ]}
          onChange={setView}
        />
        <div style={{ marginTop: 8 }}>
          {view === "write" ? (
            <textarea
              className="field"
              aria-label="Note"
              placeholder="Write in Markdown: # heading, **bold**, - list, [ ] task"
              value={d.body}
              rows={18}
              onChange={(e) => api.set({ ...d, body: e.target.value }, "body")}
            />
          ) : (
            <MdView md={d.body} minHeight="50vh" />
          )}
        </div>
        <p className="what num">
          {words(d.body).toLocaleString()} words · {d.body.length.toLocaleString()} characters
        </p>
      </main>
      <ActionBar>
        <Button
          onClick={() => {
            void navigator.clipboard?.writeText(d.body).then(() => toast("Copied"));
          }}
        >
          Copy
        </Button>
        <Button
          variant="primary"
          grow
          onClick={() => void saveText(`${fileName(noteTitle(d), "note")}.md`, d.body, "text/markdown")}
        >
          Save .md
        </Button>
      </ActionBar>
    </>
  );
}

export default function Notes({ def }: { def: AnyDef }) {
  return <DocStudio def={def} spec={SPEC} Editor={Editor} noun="note" />;
}
