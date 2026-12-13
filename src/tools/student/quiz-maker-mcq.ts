import { ToolError, type ToolDef } from "../../core/types";
import type { PdfBlock, PdfDoc } from "../../core/pdfdoc";
import { safeName } from "../_lib/docpdf";
import { seeded } from "../_lib/graphic";

type Opt = { questions: string; title: string; shuffle: boolean; seed: number; key: string };
export type Q = { q: string; options: string[]; answer: number };

const LETTERS = "abcdefgh";

/**
 * Questions as blocks: a question line, then options "a) …" (one marked with * for the right answer), or an
 * "Answer: b" line. A blank line or the next numbered question starts a new one.
 */
export function parseQuiz(text: string): Q[] {
  const out: Q[] = [];
  let cur: { q: string; options: string[]; answer: number } | null = null;
  const done = () => {
    if (!cur) return;
    const n = out.length + 1;
    if (cur.options.length < 2) throw new ToolError(`Question ${n} needs at least two options, like a) …`);
    if (cur.answer < 0) throw new ToolError(`Question ${n}: mark the right option with *, or add a line “Answer: b”.`);
    out.push(cur);
    cur = null;
  };
  for (const raw of text.replace(/\r/g, "").split("\n")) {
    const l = raw.trim();
    if (!l) {
      done();
      continue;
    }
    const ans = /^answer\s*[:-]\s*([a-h])\b/i.exec(l);
    const opt = /^(\*)?\s*([a-h])[).:]\s*(.+?)\s*(\*)?$/i.exec(l);
    if (cur && ans) {
      const i = LETTERS.indexOf(ans[1]!.toLowerCase());
      if (i >= cur.options.length) throw new ToolError(`Question ${out.length + 1}: there's no option ${ans[1]}.`);
      cur.answer = i;
    } else if (cur && opt && LETTERS.indexOf(opt[2]!.toLowerCase()) === cur.options.length) {
      if (cur.options.length >= 8) throw new ToolError(`Question ${out.length + 1} has more than 8 options.`);
      if (opt[1] || opt[4]) cur.answer = cur.options.length;
      cur.options.push(opt[3]!.slice(0, 300));
    } else {
      if (cur?.options.length) done();
      if (cur) cur.q += ` ${l}`;
      else cur = { q: l.replace(/^(?:q\s*)?\d+[.):]\s*/i, "").slice(0, 600), options: [], answer: -1 };
    }
    if (out.length > 200) throw new ToolError("Up to 200 questions.");
  }
  done();
  if (!out.length) throw new ToolError("Write a question, then its options a) b) c), marking the right one with *.");
  return out;
}

/** The quiz with each question's options shuffled (the same seed gives the same order). */
export function shuffled(qs: Q[], seed: number): Q[] {
  const r = seeded(seed);
  return qs.map((q) => {
    const idx = q.options.map((_, i) => i);
    for (let i = idx.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [idx[i], idx[j]] = [idx[j]!, idx[i]!];
    }
    return { q: q.q, options: idx.map((i) => q.options[i]!), answer: idx.indexOf(q.answer) };
  });
}

const build = (o: Opt) => {
  const qs = parseQuiz(String(o.questions ?? ""));
  return o.shuffle ? shuffled(qs, Number(o.seed)) : qs;
};
const keyLine = (qs: Q[]) => qs.map((q, i) => `${i + 1}. ${LETTERS[q.answer]}`).join("   ");

const def: ToolDef<null, string, Opt> = {
  id: "quiz-maker-mcq",
  name: "Quiz Maker (MCQ)",
  category: "Student",
  template: "generator",
  keywords: [
    "quiz maker",
    "mcq maker",
    "multiple choice test",
    "question paper",
    "quiz with answer key",
    "worksheet quiz",
  ],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Type multiple-choice questions in plain text (a question, then a) b) c) options with * on the right one) and get a clean, numbered quiz with an answer key. Shuffle the options to make a second set, then save a printable PDF with the key on its own page.",
  options: {
    defaults: {
      questions:
        "What is the chemical symbol for sodium?\na) S\nb) So\n*c) Na\nd) Sd\n\nWhich planet is closest to the Sun?\na) Venus\nb) Mercury\nc) Earth\nAnswer: b\n\n7 × 8 = ?\na) 54\nb) 56 *\nc) 64",
      title: "Science and maths quiz",
      shuffle: false,
      seed: 1,
      key: "end",
    },
    fields: [
      { key: "questions", label: "Questions (mark the right option with *)", type: "text", multiline: true },
      { key: "title", label: "Title", type: "text" },
      { key: "shuffle", label: "Shuffle the options", type: "toggle" },
      {
        key: "seed",
        label: "Set number (another number, another order)",
        type: "number",
        min: 1,
        max: 9999,
        step: 1,
        when: (o) => !!o.shuffle,
      },
      {
        key: "key",
        label: "Answer key",
        type: "segmented",
        choices: [
          ["end", "At the end"],
          ["none", "Leave out"],
        ],
      },
    ],
  },
  async run(_, o) {
    const qs = build(o);
    const body = qs
      .map((q, i) => [`${i + 1}. ${q.q}`, ...q.options.map((t, k) => `   ${LETTERS[k]}) ${t}`)].join("\n"))
      .join("\n\n");
    const title = String(o.title ?? "").trim();
    return [...(title ? [title, ""] : []), body, ...(o.key === "none" ? [] : ["", "Answer key", keyLine(qs)])].join(
      "\n",
    );
  },
  pdf: (_, o): PdfDoc[] => {
    const qs = build(o);
    const title = String(o.title ?? "").trim() || "Quiz";
    const blocks: PdfBlock[] = [
      { type: "text", text: title, size: 18, bold: true, gap: 4 },
      {
        type: "text",
        text: "Name: ______________________    Date: ____________    Score: ____ / " + qs.length,
        size: 10,
        color: "#5d5869",
        gap: 12,
      },
    ];
    qs.forEach((q, i) => {
      blocks.push({ type: "text", text: `${i + 1}. ${q.q}`, size: 11.5, bold: true, gap: 3 });
      blocks.push({
        type: "text",
        text: q.options.map((t, k) => `(${LETTERS[k]})  ${t}`).join("\n"),
        size: 11,
        gap: 10,
      });
    });
    if (o.key !== "none")
      blocks.push(
        { type: "break" },
        { type: "text", text: `${title}: answer key`, size: 14, bold: true, gap: 8 },
        { type: "text", text: keyLine(qs), size: 12 },
      );
    return [{ name: safeName(title), page: "a4", marginMm: 18, title, footer: "Page {page} of {pages}", blocks }];
  },
  examples: [
    {
      name: "three questions",
      input: null,
      expect: (r) =>
        r.startsWith("Science and maths quiz") && r.includes("   c) Na") && r.endsWith("1. c   2. b   3. b"),
    },
    {
      name: "edge: shuffled keeps the right answer",
      input: null,
      opts: { shuffle: true, seed: 7, questions: "Pick B\na) A\n*b) B\nc) C\nd) D" },
      expect: (r) => new RegExp(`([a-d])\\) B[\\s\\S]*1\\. \\1$`).test(r),
    },
    {
      name: "invalid: no right answer",
      input: null,
      opts: { questions: "Q?\na) x\nb) y" },
      error: "mark the right option",
    },
  ],
};
export default def;
