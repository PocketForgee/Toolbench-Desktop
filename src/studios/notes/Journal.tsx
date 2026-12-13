// Journal: one entry per document with its date, a mood and free writing, saved as you type. Private to the device.
import { useState } from "react";
import type { PdfBlock } from "../../core/pdfdoc";
import { ActionBar } from "../../shell/frame";
import { errorText, saveText, type AnyDef } from "../../templates/common";
import { toast } from "../../ui/feedback";
import { Button, Segmented } from "../../ui/kit";
import { DocBar, DocStudio, type EditorProps } from "../kit/DocStudio";
import { fileName, savePdf } from "../kit/export";
import { isoDay, longDay } from "../kit/log";
import type { DocSpec } from "../kit/useDoc";
import { words } from "./Notes";

export type Entry = { date: string; mood: string; body: string };

export const MOODS: [string, string][] = [
  ["1", "Low"],
  ["2", "Meh"],
  ["3", "OK"],
  ["4", "Good"],
  ["5", "Great"],
];

const PROMPTS = [
  "What went well today?",
  "What's on your mind right now?",
  "What are you grateful for?",
  "What did you learn today?",
  "What would make tomorrow good?",
  "Who made a difference to your day?",
  "What's worrying you, and what's one small step about it?",
];

export const entryTitle = (e: Entry) => {
  const first =
    e.body
      .split("\n")
      .find((l) => l.trim())
      ?.trim() ?? "";
  return `${e.date}${first ? ` · ${first.slice(0, 50)}` : ""}`;
};

const SPEC: DocSpec<Entry> = {
  tool: "journal",
  schema: 1,
  blank: () => ({ date: isoDay(), mood: "", body: "" }),
  title: entryTitle,
};

/** A different prompt each day. */
const promptFor = (iso: string) =>
  PROMPTS[Math.abs(iso.split("-").reduce((a, x) => a * 31 + Number(x), 7)) % PROMPTS.length]!;

function Editor({ api, close }: EditorProps<Entry>) {
  const d = api.doc;
  const [busy, setBusy] = useState(false);
  const pdf = async () => {
    setBusy(true);
    try {
      const blocks: PdfBlock[] = [
        { type: "text", text: longDay(d.date), size: 18, bold: true, gap: 4 },
        ...(d.mood
          ? [{ type: "text" as const, text: `Mood: ${MOODS.find(([k]) => k === d.mood)?.[1] ?? ""}`, size: 11, gap: 8 }]
          : []),
        ...d.body.split(/\n{2,}/).map((p): PdfBlock => ({ type: "text", text: p, size: 12, gap: 6 })),
      ];
      await savePdf({
        name: fileName(`Journal ${d.date}`, "journal"),
        page: "a4",
        marginMm: 22,
        title: entryTitle(d),
        blocks,
      });
    } catch (e) {
      toast("Couldn't make the PDF", errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <main className="main screen" style={{ paddingBottom: 160 }}>
        <DocBar api={api} close={close} />
        <label className="lf">
          <span>Date</span>
          <input
            type="date"
            className="field num"
            value={d.date}
            onChange={(e) => e.target.value && api.set({ ...d, date: e.target.value })}
          />
        </label>
        <div style={{ margin: "12px 0" }}>
          <Segmented<string>
            label="Mood"
            value={d.mood}
            choices={MOODS}
            onChange={(m) => api.set({ ...d, mood: d.mood === m ? "" : m })}
          />
        </div>
        <textarea
          className="field"
          aria-label="Entry"
          placeholder={promptFor(d.date)}
          rows={16}
          value={d.body}
          onChange={(e) => api.set({ ...d, body: e.target.value }, "body")}
        />
        <p className="what num">{words(d.body).toLocaleString()} words · kept on this device only</p>
      </main>
      <ActionBar>
        <Button
          onClick={() =>
            void saveText(
              `${fileName(`Journal ${d.date}`, "journal")}.txt`,
              `${longDay(d.date)}\n\n${d.body}\n`,
              "text/plain",
            )
          }
        >
          Save text
        </Button>
        <Button variant="primary" grow disabled={busy || !d.body.trim()} onClick={() => void pdf()}>
          {busy ? "Making PDF…" : "Save PDF"}
        </Button>
      </ActionBar>
    </>
  );
}

export default function Journal({ def }: { def: AnyDef }) {
  return <DocStudio def={def} spec={SPEC} Editor={Editor} noun="entry" />;
}
