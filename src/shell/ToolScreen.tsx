// /tool/<id>: loads the tool's definition and hands it to its template.
import { useEffect, useState, type ComponentType } from "react";
import { byId, metaOf } from "../core/catalog";
import { loadTool } from "../core/registry";
import { useApp } from "../core/store";
import type { TemplateName } from "../core/types";
import { Calculator } from "../templates/Calculator";
import type { AnyDef } from "../templates/common";
import { Converter } from "../templates/Converter";
import { FileTransform } from "../templates/FileTransform";
import { Generator } from "../templates/Generator";
import { Inspect } from "../templates/Inspect";
import { Studio } from "../templates/Studio";
import { TextTransform } from "../templates/TextTransform";
import { Tracker } from "../templates/Tracker";
import { Card, Empty } from "../ui/kit";
import { SubBar } from "./frame";
import { PinButton } from "./screens";

const TEMPLATES: Partial<Record<TemplateName, ComponentType<{ def: AnyDef }>>> = {
  text: TextTransform,
  generator: Generator,
  calculator: Calculator,
  converter: Converter,
  tracker: Tracker,
  file: FileTransform,
  inspect: Inspect,
  studio: Studio,
};

export function ToolScreen({ id }: { id: string }) {
  const meta = byId.get(id);
  const touch = useApp((s) => s.touch);
  const [def, setDef] = useState<AnyDef | null | undefined>(undefined);

  useEffect(() => {
    let live = true;
    loadTool(id).then((d) => live && setDef(d as AnyDef | null));
    if (meta) void touch(id);
    return () => {
      live = false;
    };
  }, [id, meta, touch]);

  const T = def ? TEMPLATES[def.template] : undefined;
  return (
    <>
      <SubBar title={meta?.name ?? "Tool"}>{meta && <PinButton id={id} />}</SubBar>
      {!meta ? (
        <main className="main screen">
          <Card className="mt-4">
            <Empty title="No such tool">It may have been renamed. Search for it instead.</Empty>
          </Card>
        </main>
      ) : def === undefined ? (
        <main className="main screen" aria-busy="true" />
      ) : T ? (
        <T key={id} def={def!} />
      ) : (
        <main className="main screen">
          <Card className="mt-4">
            <Empty title="Not built yet">
              {meta.name} arrives in a later update{metaOf(meta) ? ` · ${metaOf(meta)}` : ""}
            </Empty>
          </Card>
        </main>
      )}
    </>
  );
}
