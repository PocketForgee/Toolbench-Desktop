import { ToolError, type ToolDef } from "../../core/types";

type Opt = {
  url: string;
  start: string;
  autoplay: boolean;
  mute: boolean;
  loop: boolean;
  controls: boolean;
  privacy: boolean;
  responsive: boolean;
};

/** The 11-character video id from any YouTube link form, or a bare id. */
export function videoId(s: string): string | null {
  const t = s.trim();
  if (/^[\w-]{11}$/.test(t)) return t;
  const m =
    /(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/|v\/))([\w-]{11})/.exec(t);
  return m ? m[1]! : null;
}

/** "1:02:03", "2m30s", "90" or a link's t= into seconds. */
export function seconds(s: string, url = ""): number {
  const t = s.trim() || /[?&#]t=([\dhms]+)/.exec(url)?.[1] || "";
  if (!t) return 0;
  if (/^\d+$/.test(t)) return +t;
  const hms = /^(?:(\d+):)?(\d{1,2}):(\d{2})$/.exec(t);
  if (hms) return +(hms[1] ?? 0) * 3600 + +hms[2]! * 60 + +hms[3]!;
  const u = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(t);
  if (u && t) return +(u[1] ?? 0) * 3600 + +(u[2] ?? 0) * 60 + +(u[3] ?? 0);
  throw new ToolError('Start time looks like "1:30", "90" or "1m30s".');
}

export function embed(o: Opt): string {
  const id = videoId(String(o.url ?? ""));
  if (!id) throw new ToolError("Paste a YouTube link (watch, youtu.be, shorts or embed) or an 11-character video id.");
  const p = new URLSearchParams();
  const start = seconds(String(o.start ?? ""), String(o.url ?? ""));
  if (start) p.set("start", String(start));
  if (o.autoplay) p.set("autoplay", "1");
  if (o.mute || o.autoplay) p.set("mute", "1"); // browsers block autoplay with sound
  if (o.loop) {
    p.set("loop", "1");
    p.set("playlist", id); // YouTube loops a single video only as a one-item playlist
  }
  if (!o.controls) p.set("controls", "0");
  const q = p.toString();
  const src = `https://www.${o.privacy ? "youtube-nocookie" : "youtube"}.com/embed/${id}${q ? `?${q.replace(/&/g, "&amp;")}` : ""}`;
  const attrs = `src="${src}" title="YouTube video player" frameborder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen`;
  return o.responsive
    ? `<div style="position:relative;width:100%;aspect-ratio:16/9">\n  <iframe style="position:absolute;inset:0;width:100%;height:100%" ${attrs}></iframe>\n</div>`
    : `<iframe width="560" height="315" ${attrs}></iframe>`;
}

const def: ToolDef<null, string, Opt> = {
  id: "youtube-embed-code-generator",
  name: "YouTube Embed Code Generator",
  category: "Social",
  template: "generator",
  keywords: ["youtube embed code", "embed youtube video html", "youtube iframe", "responsive youtube embed"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Turn any YouTube link into embed code for a website: start time, autoplay (muted, as browsers require), loop, hidden controls, the privacy-enhanced no-cookie domain and a responsive 16:9 box. Made on this phone; nothing is looked up.",
  options: {
    defaults: {
      url: "https://youtu.be/dQw4w9WgXcQ?t=43",
      start: "",
      autoplay: false,
      mute: false,
      loop: false,
      controls: true,
      privacy: true,
      responsive: true,
    },
    fields: [
      { key: "url", label: "YouTube link", type: "text", placeholder: "https://www.youtube.com/watch?v=…" },
      { key: "start", label: "Start at (empty: from the link)", type: "text", placeholder: "1:30" },
      { key: "autoplay", label: "Autoplay (muted)", type: "toggle" },
      { key: "mute", label: "Start muted", type: "toggle" },
      { key: "loop", label: "Loop", type: "toggle" },
      { key: "controls", label: "Show controls", type: "toggle" },
      { key: "privacy", label: "Privacy-enhanced (no cookies until play)", type: "toggle" },
      { key: "responsive", label: "Responsive (fills its column at 16:9)", type: "toggle" },
    ],
  },
  async run(_, o) {
    return embed(o);
  },
  examples: [
    {
      name: "a youtu.be link with a time",
      input: null,
      expect: (s) => s.includes("youtube-nocookie.com/embed/dQw4w9WgXcQ?start=43") && s.includes("aspect-ratio:16/9"),
    },
    {
      name: "edge: loop needs the playlist; autoplay mutes",
      input: null,
      opts: {
        url: "https://www.youtube.com/shorts/dQw4w9WgXcQ",
        autoplay: true,
        loop: true,
        responsive: false,
        privacy: false,
        start: "1:02:03",
      },
      expect: (s) =>
        s.startsWith('<iframe width="560"') &&
        s.includes("start=3723&amp;autoplay=1&amp;mute=1&amp;loop=1&amp;playlist=dQw4w9WgXcQ"),
    },
    {
      name: "invalid: not a YouTube link",
      input: null,
      opts: { url: "https://vimeo.com/123" },
      error: "Paste a YouTube link",
    },
  ],
};
export default def;
