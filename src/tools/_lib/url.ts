// Parsing and cleaning links people paste.
import { ToolError } from "../../core/types";
import { trimUrl, URL_RE } from "./extract";

/** A URL from what people paste: "example.com/x" gets https:// in front. */
export function parseUrl(s: string): URL {
  const t = s.trim();
  if (!t) throw new ToolError("Paste a link.");
  const withScheme =
    /^[a-z][a-z\d+.-]*:/i.test(t) && !/^[\w-]+(\.[\w-]+)+:\d/.test(t) ? t : `https://${t.replace(/^\/\//, "")}`;
  try {
    return new URL(withScheme);
  } catch {
    throw new ToolError("That isn't a link a browser can open. Check for spaces or a missing part.");
  }
}

// Click IDs and campaign tags added for tracking; removing them never changes the page.
const TRACK = new Set(
  "fbclid gclid gclsrc dclid gbraid wbraid msclkid yclid twclid ttclid li_fat_id mc_cid mc_eid _hsenc _hsmi hsctatracking mkt_tok igshid igsh _ga _gl vero_id vero_conv oly_anon_id oly_enc_id rb_clickid s_cid srsltid wickedid irclickid ref_src ref_url si spm scid trk trkcampaign sc_channel".split(
    " ",
  ),
);
const byHost: [RegExp, string[]][] = [
  [/(^|\.)(x|twitter)\.com$/, ["s", "t"]],
  [/(^|\.)(youtube\.com|youtu\.be)$/, ["feature", "pp", "ab_channel"]],
  [
    /(^|\.)amazon\.[a-z.]+$/,
    ["ref", "ref_", "pf_rd_r", "pf_rd_p", "pd_rd_r", "pd_rd_w", "pd_rd_wg", "content-id", "psc", "th"],
  ],
];

export const isUtm = (k: string) => /^utm_/i.test(k);
export const isTracking = (k: string, host: string) =>
  isUtm(k) || TRACK.has(k.toLowerCase()) || byHost.some(([re, ks]) => re.test(host) && ks.includes(k));

// Redirect wrappers that hide the real link in a parameter.
const WRAP: [RegExp, string][] = [
  [/^(www\.)?google\.[a-z.]+$/, "q"],
  [/^(l|lm|m)\.facebook\.com$/, "u"],
  [/^l\.instagram\.com$/, "u"],
  [/^(www\.)?linkedin\.com$/, "url"],
  [/^out\.reddit\.com$/, "url"],
  [/^(www\.)?youtube\.com$/, "q"],
  [/^slack-redir\.net$/, "url"],
  [/^safelinks\.protection\.outlook\.com$/, "url"],
];

export function unwrap(u: URL): URL {
  for (const [host, key] of WRAP) {
    const inner = u.searchParams.get(key);
    if (
      host.test(u.hostname) &&
      inner &&
      /^https?:\/\//i.test(inner) &&
      (u.pathname === "/url" ||
        u.pathname.endsWith(".php") ||
        /redirect|redir|safelink|\/$/.test(u.pathname) ||
        u.hostname.includes("safelinks"))
    ) {
      try {
        return unwrap(new URL(inner));
      } catch {
        return u;
      }
    }
  }
  return u;
}

/** Drops parameters `drop` picks; leaves everything else, in order, untouched. */
export function dropParams(u: URL, drop: (k: string) => boolean): { url: URL; removed: string[] } {
  const removed: string[] = [];
  const keep = new URLSearchParams();
  for (const [k, v] of u.searchParams) {
    if (drop(k)) removed.push(k);
    else keep.append(k, v);
  }
  const out = new URL(u.href);
  // Rebuild only if something went, so untouched links keep their exact spelling.
  if (removed.length) out.search = keep.toString();
  return { url: out, removed };
}

/** Runs `fix` on every link in a block of text, leaving the words around them alone. `fix` returns null for "no change". */
export function eachUrl(text: string, fix: (u: URL) => string | null): string {
  return text.replace(URL_RE, (m) => {
    const raw = trimUrl(m);
    try {
      return (fix(parseUrl(raw)) ?? raw) + m.slice(raw.length);
    } catch {
      return m;
    }
  });
}
