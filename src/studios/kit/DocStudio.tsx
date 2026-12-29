// Studios that keep several documents (notes, boards, designs): a list to open, start, duplicate, import,
// export and delete them, and the editor for the one that's open, with save state and undo/redo.
import { useEffect, useRef, useState, type ComponentType } from "react";
import { db, type DocMeta } from "../../core/db";
import { pickFiles, readTextFile } from "../../core/files";
import { relTime, plural } from "../../core/format";
import { ActionBar } from "../../shell/frame";
import { About, errorText, saveText, type AnyDef } from "../../templates/common";
import { confirmBox, toast } from "../../ui/feedback";
import { Button, Card, Empty, List } from "../../ui/kit";
import { PC, useFlip } from "../../ui/motion";
import { Docs } from "../../ui/pcStart";
import { newDocId, useDoc, type DocSpec } from "./useDoc";

export type DocApi<T> = ReturnType<typeof useDoc<T>> & { doc: T };
export type EditorProps<T> = { def: AnyDef; api: DocApi<T>; id: string; close(): void };

const docFromHash = () => new URLSearchParams(location.hash.split("?")[1] ?? "").get("doc");

/** The save state, undo and redo, for the top of an editor. */
export function DocBar<T>({ api, close, title }: { api: DocApi<T>; close(): void; title?: string }) {
  const label = { loading: "Opening…", saved: "Saved", saving: "Saving…", error: "Not saved" }[api.state];
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8, margin: "4px 0 12px" }}>
      <Button onClick={close} aria-label="All documents">
        ‹ All
      </Button>
      <span
        className="what"
        role="status"
        style={{ flex: 1, color: api.state === "error" ? "var(--color-bad)" : undefined }}
        title={api.error ?? undefined}
      >
        {title ? `${title} · ` : ""}
        {label}
      </span>
      <Button onClick={api.undo} disabled={!api.canUndo} aria-label="Undo">
        ↶
      </Button>
      <Button onClick={api.redo} disabled={!api.canRedo} aria-label="Redo">
        ↷
      </Button>
    </div>
  );
}

function Open<T>({
  def,
  spec,
  id,
  Editor,
  close,
}: {
  def: AnyDef;
  spec: DocSpec<T>;
  id: string;
  Editor: ComponentType<EditorProps<T>>;
  close(): void;
}) {
  const api = useDoc(spec, id);
  if (!api.doc)
    return (
      <main className="main screen" aria-busy={api.state === "loading"}>
        {api.error && (
          <p className="err-inline" role="alert">
            {api.error}
          </p>
        )}
      </main>
    );
  return <Editor def={def} api={api as DocApi<T>} id={id} close={close} />;
}

export function DocStudio<T>({
  def,
  spec,
  Editor,
  noun = "document",
}: {
  def: AnyDef;
  spec: DocSpec<T>;
  Editor: ComponentType<EditorProps<T>>;
  noun?: string;
}) {
  const [open, setOpen] = useState<string | null>(docFromHash);
  const [list, setList] = useState<DocMeta[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const rows = useRef<HTMLUListElement>(null);
  useFlip(rows, (list ?? []).map((m) => m.id).join());

  useEffect(() => {
    if (open) return;
    let live = true;
    db.docList(spec.tool).then(
      (l) => live && setList(l),
      (e) => live && setErr(errorText(e)),
    );
    return () => {
      live = false;
    };
  }, [open, spec.tool, tick]);

  if (open) return <Open def={def} spec={spec} id={open} Editor={Editor} close={() => setOpen(null)} />;

  const duplicate = async (m: DocMeta) => {
    const d = await db.docGet(m.id);
    if (!d) return;
    await db.docPut(newDocId(), d.tool, `${d.title} (copy)`, d.body, d.schema);
    setTick((t) => t + 1);
  };
  const remove = async (m: DocMeta) => {
    if (
      !(await confirmBox(`Delete “${m.title}”?`, "It can't be brought back. Export it first to keep a copy.", "Delete"))
    )
      return;
    await db.docDelete(m.id);
    setTick((t) => t + 1);
  };
  const exportDoc = async (m: DocMeta) => {
    const d = await db.docGet(m.id);
    if (!d) return;
    const safe = d.title.replace(/[\\/:*?"<>|]+/g, "_").slice(0, 60) || noun;
    await saveText(
      `${safe}.json`,
      JSON.stringify(
        {
          app: "ultimate-tool-kit",
          tool: d.tool,
          title: d.title,
          schema: d.schema,
          body: JSON.parse(d.body) as unknown,
        },
        null,
        2,
      ),
      "application/json",
    );
  };
  const importDoc = async () => {
    setErr(null);
    const [f] = await pickFiles(["application/json"], false);
    if (!f) return;
    try {
      const j = JSON.parse(await readTextFile(f)) as {
        app?: string;
        tool?: string;
        title?: string;
        schema?: number;
        body?: unknown;
      };
      if (j.app !== "ultimate-tool-kit" || j.tool !== spec.tool)
        throw new Error(`That file isn't a ${def.name} export.`);
      await db.docPut(
        newDocId(),
        spec.tool,
        String(j.title ?? "Imported"),
        JSON.stringify(j.body),
        Number(j.schema) || 1,
      );
      toast("Imported", String(j.title ?? ""));
      setTick((t) => t + 1);
    } catch (e) {
      setErr(errorText(e));
    }
  };

  return (
    <>
      <main className="main screen doc-list" style={{ paddingBottom: 160 }}>
        <About def={def} />
        {PC ? (
          list && (
            <Docs
              def={def}
              noun={noun}
              list={list}
              rows={rows}
              open={setOpen}
              start={() => setOpen(newDocId())}
              bring={() => void importDoc()}
              duplicate={(m) => void duplicate(m)}
              save={(m) => void exportDoc(m)}
              remove={(m) => void remove(m)}
            />
          )
        ) : (
          <Card>
            {list && !list.length ? (
              <Empty title={`No ${plural(noun)} yet`}>
                Start one with New. It saves itself as you go, on this device only.
              </Empty>
            ) : (
              <List ref={rows}>
                {(list ?? []).map((m) => (
                  <li key={m.id} style={{ display: "flex", alignItems: "center", gap: 4 }}>
                    <button
                      type="button"
                      className="row"
                      style={{ flex: 1, textAlign: "left", padding: "12px 8px" }}
                      onClick={() => setOpen(m.id)}
                    >
                      <strong>{m.title}</strong>
                      <br />
                      <span className="what">Edited {relTime(m.updated)}</span>
                    </button>
                    <Button onClick={() => void duplicate(m)} aria-label={`Duplicate ${m.title}`}>
                      Copy
                    </Button>
                    <Button onClick={() => void exportDoc(m)} aria-label={`Export ${m.title}`}>
                      Export
                    </Button>
                    <Button onClick={() => void remove(m)} aria-label={`Delete ${m.title}`}>
                      Delete
                    </Button>
                  </li>
                ))}
              </List>
            )}
          </Card>
        )}
        {err && (
          <p className="err-inline" role="alert">
            {err}
          </p>
        )}
      </main>
      <ActionBar>
        <Button onClick={() => void importDoc()}>Import</Button>
        <Button variant="primary" grow onClick={() => setOpen(newDocId())}>
          New {noun}
        </Button>
      </ActionBar>
    </>
  );
}
