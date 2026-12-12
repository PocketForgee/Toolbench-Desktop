// Saved lists (snippets, bookmarks): the pure parts, kept apart from the screen so they can be tested.
export type Item = { id: string; title: string; body: string; tags: string[]; at: number };

export const tagsOf = (s: string) =>
  [
    ...new Set(
      s
        .split(/[,#]/)
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean),
    ),
  ].slice(0, 12);

/** Every word of the query must appear in the title, body or tags (case ignored); "#tag" matches tags only. */
export function search(items: Item[], q: string) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  return items.filter((it) =>
    words.every((w) =>
      w.startsWith("#")
        ? it.tags.includes(w.slice(1))
        : `${it.title}\n${it.body}\n${it.tags.join(" ")}`.toLowerCase().includes(w),
    ),
  );
}

const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", apos: "'" };
const unent = (s: string) => s.replace(/&(amp|lt|gt|quot|#39|apos);/g, (_, e: string) => ENT[e]!);

/** Browser "Export bookmarks" HTML (the Netscape format all browsers write) → items, with folder names as tags. */
export function parseBookmarksHtml(html: string, now = Date.now()): Item[] {
  const out: Item[] = [];
  const folders: (string | null)[] = [];
  let pending: string | null = null;
  const re = /<H3[^>]*>([\s\S]*?)<\/H3>|<DL[^>]*>|<\/DL>|<A\s([^>]*)>([\s\S]*?)<\/A>/gi;
  for (const m of html.matchAll(re)) {
    const tag = m[0].slice(0, 3).toUpperCase();
    if (m[1] !== undefined) pending = unent(m[1].trim());
    else if (tag === "<DL") {
      folders.push(pending);
      pending = null;
    } else if (tag === "</D") folders.pop();
    else {
      const href = /HREF="([^"]*)"/i.exec(m[2] ?? "")?.[1];
      if (!href || !/^(https?|ftp):/i.test(href)) continue;
      const added = Number(/ADD_DATE="(\d+)"/i.exec(m[2] ?? "")?.[1]);
      out.push({
        id: `b${out.length}-${now}`,
        title: unent((m[3] ?? "").replace(/<[^>]+>/g, "").trim()) || href,
        body: unent(href),
        tags: tagsOf(
          folders
            .filter(
              (f): f is string => !!f && !/^(bookmarks( bar| toolbar| menu)?|other bookmarks|favorites bar)$/i.test(f),
            )
            .join(","),
        ),
        at: added ? added * 1000 : now,
      });
    }
  }
  return out;
}

/** Back to the same HTML format, so the list can be imported into any browser. */
export function toBookmarksHtml(items: Item[]) {
  const esc = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  return [
    "<!DOCTYPE NETSCAPE-Bookmark-file-1>",
    '<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">',
    "<TITLE>Bookmarks</TITLE>",
    "<H1>Bookmarks</H1>",
    "<DL><p>",
    ...items.map(
      (it) =>
        `    <DT><A HREF="${esc(it.body)}" ADD_DATE="${Math.floor(it.at / 1000)}"${it.tags.length ? ` TAGS="${esc(it.tags.join(","))}"` : ""}>${esc(it.title)}</A>`,
    ),
    "</DL><p>",
  ].join("\n");
}

/** A web address as typed ("example.com/page") → a full URL, or null. */
export function normalUrl(s: string): string | null {
  const t = s.trim();
  if (!t || /\s/.test(t)) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(t) ? t : `https://${t}`;
  try {
    const u = new URL(withScheme);
    return /^(https?|ftp):$/.test(u.protocol) && u.hostname.includes(".") ? u.href : null;
  } catch {
    return null;
  }
}
