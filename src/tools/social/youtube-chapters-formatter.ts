import type { ToolDef } from "../../core/types";

type Opt = { hours: boolean };

/** 1:02:03, 01:02, [3:04], 1h2m3s, 90s → seconds. */
function seconds(t: string): number | null {
  const hms = /^(\d+)h(?:(\d+)m)?(?:(\d+)s)?$|^(\d+)m(?:(\d+)s)?$|^(\d+)s$/i.exec(t);
  if (hms) {
    const n = (x?: string) => Number(x ?? 0);
    return hms[1] !== undefined
      ? n(hms[1]) * 3600 + n(hms[2]) * 60 + n(hms[3])
      : hms[4] !== undefined
        ? n(hms[4]) * 60 + n(hms[5])
        : n(hms[6]);
  }
  const p = t.split(":").map(Number);
  if (p.length < 2 || p.length > 3 || p.some((x) => !Number.isInteger(x) || x < 0) || p.slice(1).some((x) => x > 59))
    return null;
  return p.reduce((a, b) => a * 60 + b, 0);
}

const stamp = (s: number, hours: boolean) => {
  const h = Math.floor(s / 3600),
    m = Math.floor((s % 3600) / 60),
    sec = String(s % 60).padStart(2, "0");
  return h || hours ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
};

const TIME = /\[?\(?(\d+:\d{1,2}(?::\d{1,2})?|\d+h(?:\d+m)?(?:\d+s)?|\d+m(?:\d+s)?|\d+s)\)?\]?/i;

const def: ToolDef<string, string, Opt> = {
  id: "youtube-chapters-formatter",
  name: "YouTube Chapters Formatter",
  category: "Social",
  template: "text",
  keywords: ["youtube chapters", "timestamps", "video chapters", "chapter markers", "description timestamps"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    'Turns rough notes ("intro - 0:00", "[12:05] Q&A", "1h2m Wrap up") into chapters YouTube recognises: sorted, starting at 0:00, one per line. Warns about YouTube\'s rules: at least 3 chapters, each 10 seconds or longer.',
  options: {
    defaults: { hours: false },
    fields: [{ key: "hours", label: "Always show hours (0:00:00)", type: "toggle" }],
  },
  async run(text, o) {
    const rows: { s: number; title: string }[] = [];
    for (const line of text.split(/\r?\n/)) {
      const m = TIME.exec(line);
      if (!m) continue;
      const s = seconds(m[1]!);
      if (s === null) continue;
      const title = (line.slice(0, m.index) + " " + line.slice(m.index + m[0].length))
        .replace(/^[\s\-–—:|•·*]+|[\s\-–—:|•·]+$/g, "")
        .replace(/\s+/g, " ");
      rows.push({ s, title: title || "Chapter" });
    }
    if (!rows.length) return "";
    rows.sort((a, b) => a.s - b.s);
    const warn: string[] = [];
    if (rows[0]!.s !== 0) {
      rows.unshift({ s: 0, title: "Intro" });
      warn.push("Added 0:00 Intro: YouTube needs the first chapter at 0:00.");
    }
    if (rows.length < 3) warn.push("YouTube needs at least 3 chapters to show them.");
    rows.forEach((r, i) => {
      const next = rows[i + 1];
      if (next && next.s - r.s < 10)
        warn.push(`“${r.title}” is ${next.s - r.s} s long; chapters must be 10 s or more.`);
    });
    const hours = o.hours === true || rows.at(-1)!.s >= 3600;
    const out = rows.map((r) => `${stamp(r.s, hours)} ${r.title}`).join("\n");
    return warn.length ? `${out}\n\n${warn.map((w) => `⚠ ${w}`).join("\n")}` : out;
  },
  examples: [
    {
      name: "rough notes",
      input: "Q&A [12:05]\nintro - 0:00\n2:30 — Setup\n1h2m3s Wrap up",
      expect: "0:00:00 intro\n0:02:30 Setup\n0:12:05 Q&A\n1:02:03 Wrap up",
    },
    {
      name: "edge: missing 0:00 and a short chapter",
      input: "0:05 Hello\n0:10 Main",
      expect:
        "0:00 Intro\n0:05 Hello\n0:10 Main\n\n⚠ Added 0:00 Intro: YouTube needs the first chapter at 0:00.\n⚠ “Intro” is 5 s long; chapters must be 10 s or more.\n⚠ “Hello” is 5 s long; chapters must be 10 s or more.",
    },
    { name: "edge: no times", input: "just words", expect: "" },
  ],
};
export default def;
