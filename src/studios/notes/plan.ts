// The Daily Planner's document and its printable page.
import type { PdfDoc } from "../../core/pdfdoc";
import { longDay } from "../kit/log";

export type Plan = {
  date: string;
  top: string[];
  done: boolean[];
  hours: Record<number, string>;
  notes: string;
  start: number;
  end: number;
};

export function planPdf(p: Plan): PdfDoc {
  const hours = Array.from({ length: p.end - p.start + 1 }, (_, i) => p.start + i);
  return {
    name: `Plan ${p.date}`,
    page: "a4",
    marginMm: 16,
    title: `Plan for ${p.date}`,
    blocks: [
      { type: "text", text: longDay(p.date), size: 18, bold: true, gap: 6 },
      { type: "text", text: "Top three", size: 12, bold: true, gap: 3 },
      ...p.top.map((t, i) => ({
        type: "text" as const,
        text: `${p.done[i] ? "[x]" : "[  ]"}  ${t}`,
        size: 12,
        gap: 3,
      })),
      { type: "space", mm: 4 },
      {
        type: "table",
        cols: [{ w: 1 }, { w: 6 }],
        head: ["Time", "Plan"],
        rows: hours.map((h) => [`${String(h).padStart(2, "0")}:00`, p.hours[h] ?? ""]),
        size: 11,
        lines: "#c8c8c8",
      },
      { type: "space", mm: 4 },
      { type: "text", text: "Notes", size: 12, bold: true, gap: 3 },
      { type: "text", text: p.notes || " ", size: 11 },
    ],
  };
}
