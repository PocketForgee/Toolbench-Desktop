// Markdown Editor: a toolbar for headings, bold, lists, links, code and tables; write, preview or both side by
// side; an outline; and save as .md or a standalone .html page. Documents save as you type.
import { useRef, useState } from "react";
import { ActionBar } from "../../shell/frame";
import { errorText, saveText, type AnyDef } from "../../templates/common";
import { mdToHtml } from "../../tools/text/markdown-to-html";
import { CSS } from "../../tools/text/markdown-preview";
import { toast } from "../../ui/feedback";
import { Button, Segmented } from "../../ui/kit";
import { DocBar, DocStudio, type EditorProps } from "../kit/DocStudio";
import { fileName } from "../kit/export";
import { MdView } from "../kit/MdView";
import type { DocSpec } from "../kit/useDoc";
import { words } from "../notes/Notes";
import { headings, prefixLines, wrapSel, type Sel } from "./md";

type Doc = { title: string; md: string };
const SPEC: DocSpec<Doc> = {
  tool: "markdown-editor",
  schema: 1,
  blank: () => ({
    title: "",
    md: "# Title\n\nWrite here. **Bold**, *italic*, `code`, [a link](https://example.com).\n\n- A list\n- Of things\n",
  }),
  title: (d) => d.title || headings(d.md)[0]?.text || "",
};

const TOOLS: [string, string, (s: Sel) => Sel][] = [
  ["H", "Heading", (s) => prefixLines(s, "## ")],
  ["B", "Bold", (s) => wrapSel(s, "**", "**", "bold")],
  ["I", "Italic", (s) => wrapSel(s, "*", "*", "italic")],
  ["List", "Bulleted list", (s) => prefixLines(s, "- ")],
  ["1. List", "Numbered list", (s) => prefixLines(s, (i) => `${i + 1}. `)],
  ["Task", "Task list", (s) => prefixLines(s, "- [ ] ")],
  ["Quote", "Quote", (s) => prefixLines(s, "> ")],
  [
    "Code",
    "Code",
    (s) => (s.text.slice(s.a, s.b).includes("\n") ? wrapSel(s, "```\n", "\n```") : wrapSel(s, "`", "`", "code")),
  ],
  ["Link", "Link", (s) => wrapSel(s, "[", "](https://)", "link text")],
  ["Table", "Table", (s) => wrapSel(s, "\n| Column | Column |\n| --- | --- |\n| ", " | |\n", "cell")],
];

function Editor({ api, close }: EditorProps<Doc>) {
  const d = api.doc;
  const [view, setView] = useState<"write" | "both" | "preview">("write");
  const ta = useRef<HTMLTextAreaElement>(null);
  const apply = (fn: (s: Sel) => Sel) => {
    const el = ta.current;
    if (!el) return;
    const r = fn({ text: d.md, a: el.selectionStart, b: el.selectionEnd });
    api.set({ ...d, md: r.text });
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(r.a, r.b);
    });
  };
  const html = async () => {
    try {
      const body = await mdToHtml(d.md);
      const t = SPEC.title(d) || "Document";
      await saveText(
        `${fileName(t, "document")}.html`,
        `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${t.replace(/</g, "&lt;")}</title><style>${CSS(false)}body{max-width:760px;margin:auto}</style></head><body>${body}</body></html>\n`,
        "text/html",
      );
    } catch (e) {
      toast("Couldn't save", errorText(e));
    }
  };
  const outline = headings(d.md);
  return (
    <>
      <main className="main screen" style={{ paddingBottom: 160 }}>
        <DocBar api={api} close={close} />
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginBottom: 8 }}>
          <Segmented<"write" | "both" | "preview">
            label="Show"
            value={view}
            choices={[
              ["write", "Write"],
              ["both", "Both"],
              ["preview", "Preview"],
            ]}
            onChange={setView}
          />
        </div>
        {view !== "preview" && (
          <div
            role="toolbar"
            aria-label="Formatting"
            style={{ display: "flex", gap: 4, flexWrap: "wrap", marginBottom: 8 }}
          >
            {TOOLS.map(([k, label, fn]) => (
              <button
                key={label}
                type="button"
                className="chip"
                aria-label={label}
                title={label}
                onClick={() => apply(fn)}
                style={{ minWidth: 44 }}
              >
                {k}
              </button>
            ))}
          </div>
        )}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: view === "both" ? "repeat(auto-fit, minmax(280px, 1fr))" : "1fr",
            gap: 8,
          }}
        >
          {view !== "preview" && (
            <textarea
              ref={ta}
              className="field mono"
              aria-label="Markdown"
              rows={20}
              value={d.md}
              onChange={(e) => api.set({ ...d, md: e.target.value }, "md")}
              onKeyDown={(e) => {
                const k = e.key.toLowerCase();
                if ((e.ctrlKey || e.metaKey) && (k === "b" || k === "i" || k === "k")) {
                  e.preventDefault();
                  apply(TOOLS[k === "b" ? 1 : k === "i" ? 2 : 8]![2]);
                }
              }}
              style={{ fontSize: 15 }}
            />
          )}
          {view !== "write" && <MdView md={d.md} minHeight="60vh" />}
        </div>
        <p className="what num">
          {words(d.md).toLocaleString()} words · about {Math.max(1, Math.round(words(d.md) / 230))} min to read
        </p>
        {outline.length > 1 && (
          <details>
            <summary>Outline ({outline.length})</summary>
            <ul className="list">
              {outline.map((h, i) => (
                <li key={i} style={{ paddingLeft: (h.level - 1) * 16 }}>
                  {h.text}
                </li>
              ))}
            </ul>
          </details>
        )}
      </main>
      <ActionBar>
        <Button onClick={() => void html()}>Save .html</Button>
        <Button
          variant="primary"
          grow
          onClick={() => void saveText(`${fileName(SPEC.title(d), "document")}.md`, d.md, "text/markdown")}
        >
          Save .md
        </Button>
      </ActionBar>
    </>
  );
}

export default function MarkdownEditor({ def }: { def: AnyDef }) {
  return <DocStudio def={def} spec={SPEC} Editor={Editor} noun="document" />;
}
