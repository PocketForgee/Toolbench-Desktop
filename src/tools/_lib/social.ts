// Post length the way each network counts it.
import { URL_RE } from "./extract";

const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });
export const graphemeCount = (s: string) => [...graphemes.segment(s)].length;

// twitter-text v3 config: these ranges weigh 1, everything else 2; any emoji is 2; a link is always 23.
const LIGHT: [number, number][] = [
  [0, 4351],
  [8192, 8205],
  [8208, 8223],
  [8242, 8247],
];
const light = (cp: number) => LIGHT.some(([a, b]) => cp >= a && cp <= b);

/** Weighted length on X (and the same rule for links on Mastodon, which counts 23 per link). */
export function xLength(text: string): number {
  let n = 0;
  const t = text.normalize("NFC").replace(URL_RE, () => {
    n += 23;
    return "";
  });
  for (const { segment } of graphemes.segment(t)) {
    if (/\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(segment)) n += 2;
    else for (const ch of segment) n += light(ch.codePointAt(0)!) ? 1 : 2;
  }
  return n;
}

const mastodonLength = (text: string) => {
  const links = text.match(URL_RE)?.length ?? 0;
  return graphemeCount(text.replace(URL_RE, "")) + 23 * links;
};

export type Network = { id: string; name: string; limit: number; count: (s: string) => number };

// Published limits as of 2026: X 280 (non-Premium), Threads 500, Bluesky 300 graphemes, Mastodon 500 (default
// server), LinkedIn post 3,000, Instagram caption 2,200, Facebook post 63,206, TikTok caption 4,000,
// YouTube title 100 and description 5,000, Pinterest description 500.
export const NETWORKS: Network[] = [
  { id: "x", name: "X", limit: 280, count: xLength },
  { id: "threads", name: "Threads", limit: 500, count: graphemeCount },
  { id: "bluesky", name: "Bluesky", limit: 300, count: graphemeCount },
  { id: "mastodon", name: "Mastodon", limit: 500, count: mastodonLength },
  { id: "linkedin", name: "LinkedIn post", limit: 3000, count: graphemeCount },
  { id: "instagram", name: "Instagram caption", limit: 2200, count: graphemeCount },
  { id: "facebook", name: "Facebook post", limit: 63206, count: graphemeCount },
  { id: "tiktok", name: "TikTok caption", limit: 4000, count: graphemeCount },
  { id: "yt-title", name: "YouTube title", limit: 100, count: graphemeCount },
  { id: "yt-desc", name: "YouTube description", limit: 5000, count: graphemeCount },
  { id: "pinterest", name: "Pinterest description", limit: 500, count: graphemeCount },
];
