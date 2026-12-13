// Gantt Chart Maker: tasks with a start (or "after" another task), a length in days and progress, drawn as bars on
// a day grid with month labels.
import { ACCENT, esc, FONT, INK, LINE, PASTELS, svgDoc, textW } from "./svg";

export type Task = { id: string; name: string; start: string; days: number; done: number; after?: string };
export type GanttDoc = { title: string; tasks: Task[] };

const DAY = 86400000;
const parse = (iso: string) => {
  const t = Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
  return Number.isFinite(t) ? t : NaN;
};
export const iso = (t: number) => new Date(t).toISOString().slice(0, 10);

/** Each task's real start and end (UTC day numbers): "after" tasks start the day their dependency ends. */
export function schedule(tasks: Task[]) {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const out = new Map<string, { s: number; e: number }>();
  const at = (t: Task, seen: Set<string>): { s: number; e: number } => {
    const got = out.get(t.id);
    if (got) return got;
    const dep = t.after ? byId.get(t.after) : undefined;
    let s: number;
    if (dep && !seen.has(dep.id)) s = at(dep, new Set(seen).add(t.id)).e;
    else s = Math.floor(parse(t.start) / DAY);
    if (!Number.isFinite(s)) s = 0;
    const r = { s, e: s + Math.max(0, Math.round(t.days) || 0) };
    out.set(t.id, r);
    return r;
  };
  for (const t of tasks) at(t, new Set([t.id]));
  return out;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const ROW = 30;
const HEAD = 40;

/** The chart as SVG markup and its box. `today` (YYYY-MM-DD) draws a line when it falls inside. */
export function ganttInner(d: GanttDoc, today?: string) {
  const sch = schedule(d.tasks);
  const spans = [...sch.values()];
  if (!spans.length) return { inner: "", box: { x: 0, y: 0, w: 300, h: HEAD } };
  const s0 = Math.min(...spans.map((x) => x.s));
  const s1 = Math.max(...spans.map((x) => x.e), s0 + 1);
  const span = s1 - s0;
  const dw = Math.max(4, Math.min(28, 900 / span));
  const lw = Math.min(260, Math.max(100, ...d.tasks.map((t) => textW(t.name, 13) + 16)));
  const x = (day: number) => lw + (day - s0) * dw;
  const h = HEAD + d.tasks.length * ROW;
  const parts: string[] = [];
  // Month labels and lines; day ticks when there's room.
  for (let day = s0; day <= s1; day++) {
    const dt = new Date(day * DAY);
    if (dt.getUTCDate() === 1 || day === s0) {
      parts.push(`<line x1="${x(day)}" y1="0" x2="${x(day)}" y2="${h}" stroke="${LINE}"/>`);
      parts.push(
        `<text x="${x(day) + 4}" y="14" font-size="12" fill="${INK}">${MONTHS[dt.getUTCMonth()]} ${dt.getUTCFullYear()}</text>`,
      );
    }
    if (dw >= 14)
      parts.push(
        `<text x="${x(day) + dw / 2}" y="32" font-size="10" text-anchor="middle" fill="#6b6778">${dt.getUTCDate()}</text>`,
      );
  }
  d.tasks.forEach((t, i) => {
    const { s, e } = sch.get(t.id)!;
    const y = HEAD + i * ROW;
    const c = PASTELS[i % PASTELS.length]!;
    const w = Math.max((e - s) * dw, 3);
    const done = Math.min(100, Math.max(0, t.done || 0));
    if (i % 2) parts.push(`<rect x="0" y="${y}" width="${x(s1) + 8}" height="${ROW}" fill="#f7f2e8" opacity="0.6"/>`);
    parts.push(
      `<text x="6" y="${y + 19}" font-size="13" fill="${INK}">${esc(t.name.length > 34 ? `${t.name.slice(0, 33)}…` : t.name)}</text>`,
    );
    if (e === s) {
      const cx = x(s);
      parts.push(`<path d="M${cx} ${y + 7}l8 8-8 8-8-8z" fill="${ACCENT}"/>`);
    } else {
      parts.push(`<rect x="${x(s)}" y="${y + 6}" width="${w}" height="${ROW - 12}" rx="4" fill="${c}"/>`);
      if (done)
        parts.push(
          `<rect x="${x(s)}" y="${y + 6}" width="${(w * done) / 100}" height="${ROW - 12}" rx="4" fill="${INK}" opacity="0.25"/>`,
        );
    }
    if (t.after && sch.has(t.after)) {
      const j = d.tasks.findIndex((o) => o.id === t.after);
      const py = HEAD + j * ROW + ROW / 2;
      parts.push(
        `<path d="M${x(s)} ${py}H${x(s) - 4}V${y + ROW / 2}H${x(s)}" fill="none" stroke="#6b6778" stroke-width="1"/>`,
      );
    }
  });
  if (today) {
    const td = Math.floor(parse(today) / DAY);
    if (td >= s0 && td <= s1)
      parts.push(`<line x1="${x(td)}" y1="20" x2="${x(td)}" y2="${h}" stroke="#c2410c" stroke-width="1.5"/>`);
  }
  parts.push(`<line x1="${lw - 4}" y1="0" x2="${lw - 4}" y2="${h}" stroke="${LINE}"/>`);
  return { inner: `<g ${FONT}>${parts.join("")}</g>`, box: { x: 0, y: 0, w: x(s1) + 8, h } };
}

export const ganttSvg = (d: GanttDoc) => {
  const g = ganttInner(d);
  return svgDoc(g.box, g.inner);
};

const cell = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
export function ganttCsv(d: GanttDoc) {
  const sch = schedule(d.tasks);
  const name = new Map(d.tasks.map((t) => [t.id, t.name]));
  return (
    [
      "Task,Start,End,Days,Done %,After",
      ...d.tasks.map((t) => {
        const { s, e } = sch.get(t.id)!;
        return [
          t.name,
          iso(s * DAY),
          iso(Math.max(s, e - 1) * DAY),
          String(e - s),
          String(t.done || 0),
          (t.after && name.get(t.after)) || "",
        ]
          .map(cell)
          .join(",");
      }),
    ].join("\r\n") + "\r\n"
  );
}
