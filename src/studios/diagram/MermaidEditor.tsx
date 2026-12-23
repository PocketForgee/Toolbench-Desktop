// Mermaid Diagram Editor: write Mermaid code, see the diagram as you type, start from examples of each kind, and
// save it as SVG, PNG or .mmd.
import { ActionBar } from "../../shell/frame";
import { saveText, type AnyDef } from "../../templates/common";
import { Button, Card } from "../../ui/kit";
import { DocBar, DocStudio, type EditorProps } from "../kit/DocStudio";
import { fileName } from "../kit/export";
import type { DocSpec } from "../kit/useDoc";
import { MermaidView, useMermaid } from "./MermaidView";
import { SaveImage } from "./SaveImage";

export type Mmd = { title: string; code: string };

export const EXAMPLES: Record<string, string> = {
  Flowchart:
    "flowchart TD\n  A([Start]) --> B[Fill in the form]\n  B --> C{All fields OK?}\n  C -->|Yes| D[Send]\n  C -->|No| B\n  D --> E([Done])",
  Sequence:
    "sequenceDiagram\n  participant App\n  participant Server\n  App->>Server: Log in\n  Server-->>App: Token\n  App->>Server: Get profile\n  Server-->>App: Profile",
  Class: "classDiagram\n  class Animal {\n    +String name\n    +speak()\n  }\n  class Dog\n  Animal <|-- Dog",
  State:
    "stateDiagram-v2\n  [*] --> Draft\n  Draft --> Review\n  Review --> Draft: changes\n  Review --> Published\n  Published --> [*]",
  ER: "erDiagram\n  CUSTOMER ||--o{ ORDER : places\n  ORDER ||--|{ ITEM : contains\n  CUSTOMER {\n    string name\n    string email\n  }",
  Gantt:
    "gantt\n  title Launch\n  dateFormat YYYY-MM-DD\n  section Build\n  Design :a1, 2026-01-05, 7d\n  Code :after a1, 14d\n  section Ship\n  Release :milestone, 2026-01-30, 0d",
  Pie: 'pie title Time spent\n  "Work" : 8\n  "Sleep" : 8\n  "Family" : 4\n  "Other" : 4',
  Mindmap:
    "mindmap\n  root((Trip))\n    Travel\n      Train\n      Taxi\n    Stay\n      Hotel\n    Plan\n      Museums",
  Timeline:
    "timeline\n  title History of the project\n  2024 : Idea\n  2025 : First version : 1,000 users\n  2026 : Version 2",
};

const SPEC: DocSpec<Mmd> = {
  tool: "mermaid-diagram-editor",
  schema: 1,
  blank: () => ({ title: "", code: EXAMPLES.Flowchart! }),
  title: (d) => d.title || d.code.split("\n")[0]!.trim().slice(0, 40),
};

function Editor({ api, close }: EditorProps<Mmd>) {
  const d = api.doc;
  const got = useMermaid(d.code);
  const name = fileName(SPEC.title(d), "diagram");
  return (
    <>
      <main className="main screen" style={{ paddingBottom: 160 }}>
        <DocBar api={api} close={close} />
        <input
          className="field"
          aria-label="Diagram name"
          placeholder="Diagram name"
          value={d.title}
          onChange={(e) => api.set({ ...d, title: e.target.value }, "title")}
          style={{ fontWeight: 600, marginBottom: 8 }}
        />
        <MermaidView got={got} label="Diagram" />
        <div className="ws-side ws-even">
          <textarea
            className="field mono"
            aria-label="Mermaid code"
            spellCheck={false}
            autoCapitalize="off"
            rows={12}
            value={d.code}
            onChange={(e) => api.set({ ...d, code: e.target.value }, "code")}
            style={{ marginTop: 8 }}
          />
          <Card>
            <div className="opt">
              <div className="opt-h">
                <span>Start from an example</span>
              </div>
              <div className="chips">
                {Object.keys(EXAMPLES).map((k) => (
                  <button key={k} type="button" className="chip" onClick={() => api.set({ ...d, code: EXAMPLES[k]! })}>
                    {k}
                  </button>
                ))}
              </div>
            </div>
          </Card>
        </div>
      </main>
      <ActionBar>
        <Button onClick={() => void saveText(`${name}.mmd`, d.code, "text/plain")}>.mmd</Button>
        <SaveImage svg={() => got?.svg ?? ""} name={name} disabled={!got?.svg || got.code !== d.code} />
      </ActionBar>
    </>
  );
}

export default function MermaidEditor({ def }: { def: AnyDef }) {
  return <DocStudio def={def} spec={SPEC} Editor={Editor} noun="diagram" />;
}
