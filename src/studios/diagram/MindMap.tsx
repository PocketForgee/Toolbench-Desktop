// Mind Map: edit the ideas as an outline (add, indent, outdent) and see the map drawn beside it. Tap a box on the
// map to pick it in the outline.
import { useMemo, useState } from "react";
import { ActionBar } from "../../shell/frame";
import { saveText, type AnyDef } from "../../templates/common";
import { Button } from "../../ui/kit";
import { DocBar, DocStudio, type EditorProps } from "../kit/DocStudio";
import { fileName } from "../kit/export";
import { PanZoom } from "../kit/PanZoom";
import type { DocSpec } from "../kit/useDoc";
import * as M from "./mindModel";
import { SaveImage } from "./SaveImage";

const SPEC: DocSpec<M.MindDoc> = {
  tool: "mind-map",
  schema: 1,
  blank: M.blankMind,
  title: (d) => d.root.text,
};

function Editor({ api, close }: EditorProps<M.MindDoc>) {
  const d = api.doc;
  const [sel, setSel] = useState<string>(d.root.id);
  const lay = useMemo(() => M.layout(d), [d]);
  const inner = useMemo(() => M.mindInner(d, sel), [d, sel]);
  const rows = M.walk(d.root);
  const name = fileName(d.root.text, "mind-map");
  const add = (fn: (d: M.MindDoc, id: string, newId: string) => M.MindDoc, id: string) => {
    const nid = M.nodeId();
    api.set(fn(d, id, nid));
    setSel(nid);
    requestAnimationFrame(() => document.getElementById(`mm-${nid}`)?.focus());
  };
  return (
    <>
      <main className="main screen" style={{ paddingBottom: 160 }}>
        <DocBar api={api} close={close} />
        <PanZoom label={`Mind map of ${d.root.text}`} box={lay.box} height="45vh">
          <g
            onClick={(e) => {
              const id = (e.target as Element).getAttribute("data-id");
              if (id) {
                setSel(id);
                document.getElementById(`mm-${id}`)?.focus();
              }
            }}
            dangerouslySetInnerHTML={{ __html: inner }}
          />
        </PanZoom>
        <div className="ws-side">
          <ul className="list" aria-label="Outline" style={{ marginTop: 12 }}>
            {rows.map(({ n, depth, parent, i }) => (
              <li
                key={n.id}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 4,
                  paddingLeft: depth * 20,
                  background: sel === n.id ? "var(--color-hl)" : undefined,
                  borderRadius: 8,
                }}
              >
                <input
                  id={`mm-${n.id}`}
                  className="field"
                  aria-label={depth ? `Idea, level ${depth}` : "Main idea"}
                  value={n.text}
                  placeholder="Type an idea"
                  style={{ flex: 1, fontWeight: depth ? undefined : 600 }}
                  onFocus={() => setSel(n.id)}
                  onChange={(e) => api.set(M.setText(d, n.id, e.target.value), `t${n.id}`)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      add(M.addSibling, n.id);
                    } else if (e.key === "Tab") {
                      e.preventDefault();
                      api.set(e.shiftKey ? M.outdent(d, n.id) : M.indent(d, n.id));
                      requestAnimationFrame(() => document.getElementById(`mm-${n.id}`)?.focus());
                    }
                  }}
                />
                {sel === n.id && (
                  <>
                    <Button aria-label="Add a sub-idea" onClick={() => add(M.addChild, n.id)}>
                      +
                    </Button>
                    {depth > 1 && (
                      <Button aria-label="Move out a level" onClick={() => api.set(M.outdent(d, n.id))}>
                        ←
                      </Button>
                    )}
                    {parent && i > 0 && (
                      <Button aria-label="Move in a level" onClick={() => api.set(M.indent(d, n.id))}>
                        →
                      </Button>
                    )}
                    {parent && (
                      <Button
                        aria-label={`Delete ${n.text || "idea"} and its sub-ideas`}
                        onClick={() => api.set(M.remove(d, n.id))}
                      >
                        ×
                      </Button>
                    )}
                  </>
                )}
              </li>
            ))}
          </ul>
          <p className="what">Enter adds the next idea; Tab and Shift+Tab move it in and out a level.</p>
        </div>
      </main>
      <ActionBar>
        <Button onClick={() => void saveText(`${name}.md`, M.toMarkdown(d), "text/markdown")}>Outline</Button>
        <SaveImage svg={() => M.mindSvg(d)} name={name} />
      </ActionBar>
    </>
  );
}

export default function MindMap({ def }: { def: AnyDef }) {
  return <DocStudio def={def} spec={SPEC} Editor={Editor} noun="map" />;
}
