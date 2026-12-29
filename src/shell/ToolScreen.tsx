// /tool/<id>: loads the tool's definition and hands it to its template.
import { PC } from "../ui/motion";
import { lazy, Suspense, useEffect, useState, type ComponentType } from "react";
import { byId, metaOf, PLATFORM } from "../core/catalog";
import { loadTool } from "../core/registry";
import { useApp } from "../core/store";
import type { TemplateName } from "../core/types";
import type { AnyDef } from "../templates/common";
import { Card, Empty } from "../ui/kit";
import { SubBar } from "./frame";
import { HeadSlot } from "./headslot";
import { PinButton } from "./screens";

// Each template loads with the first tool that uses it, which keeps them out of the startup bundle.
const T = <K extends string>(load: () => Promise<Record<K, ComponentType<{ def: AnyDef }>>>, name: K) =>
  lazy(() => load().then((m) => ({ default: m[name] })));
const TEMPLATES: Partial<Record<TemplateName, ComponentType<{ def: AnyDef }>>> = {
  text: T(() => import("../templates/TextTransform"), "TextTransform"),
  generator: T(() => import("../templates/Generator"), "Generator"),
  calculator: T(() => import("../templates/Calculator"), "Calculator"),
  converter: T(() => import("../templates/Converter"), "Converter"),
  tracker: T(() => import("../templates/Tracker"), "Tracker"),
  file: T(() => import("../templates/FileTransform"), "FileTransform"),
  inspect: T(() => import("../templates/Inspect"), "Inspect"),
  studio: T(() => import("../templates/Studio"), "Studio"),
};

const ToolAside =
  __PC__ || import.meta.env.DEV ? lazy(() => import("./desktop").then((m) => ({ default: m.ToolAside }))) : null;

/** Studios that use the whole window on Windows: editors, viewers, boards and canvases. */
const WIDE = new Set(
  "csv-studio excel-viewer json-studio parquet-viewer css-playground flexbox-playground html-css-js-playground javascript-playground mermaid-diagram-editor comic-reader-cbz-cbr-cb7 folder-compare image-viewer photo-editor screenshot-annotator-arrows-numbered-steps subtitle-editor-srt-vtt latex-editor page-organizer pdf-annotator pdf-editor pdf-studio pdf-form-builder flowchart-maker gantt-chart-maker kanban-board mind-map whiteboard-sketchpad markdown-editor teleprompter".split(
    " ",
  ),
);

export function ToolScreen({ id }: { id: string }) {
  const meta = byId.get(id);
  const touch = useApp((s) => s.touch);
  const [def, setDef] = useState<AnyDef | null | undefined>(undefined);
  const [slot, setSlot] = useState<HTMLElement | null>(null);

  useEffect(() => {
    let live = true;
    loadTool(id).then((d) => live && setDef(d as AnyDef | null));
    if (meta) void touch(id);
    return () => {
      live = false;
    };
  }, [id, meta, touch]);

  const Tpl = def ? TEMPLATES[def.template] : undefined;
  return (
    <div
      className="toolpage"
      data-tpl={def?.template}
      data-wide={WIDE.has(id) || undefined}
      data-cat={PC ? meta?.category : undefined}
    >
      <SubBar title={meta?.name ?? "Tool"} sub={meta?.category}>
        <span ref={setSlot} className="headslot" />
        {meta && <PinButton id={id} />}
      </SubBar>
      {!meta ? (
        <main className="main screen">
          <Card className="mt-4">
            <Empty icon="search" title="No such tool">
              It may have been renamed. Search for it instead.
            </Empty>
          </Card>
        </main>
      ) : def === undefined ? (
        <main className="main screen" aria-busy="true" />
      ) : Tpl ? (
        <HeadSlot.Provider value={slot}>
          <Suspense fallback={<main className="main screen" aria-busy="true" />}>
            <Tpl key={id} def={def!} />
          </Suspense>
        </HeadSlot.Provider>
      ) : (
        <main className="main screen">
          <Card className="mt-4">
            <Empty title="Not built yet">
              {meta.name} arrives in a later update{metaOf(meta) ? ` · ${metaOf(meta)}` : ""}
            </Empty>
          </Card>
        </main>
      )}
      {PLATFORM === "windows" && ToolAside && meta && (
        <Suspense>
          <ToolAside t={meta} />
        </Suspense>
      )}
    </div>
  );
}
