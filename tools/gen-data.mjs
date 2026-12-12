// Builds the bundled word, rhyme, emoji and icon data in src/data/ from their upstream packages.
// Usage: node tools/gen-data.mjs <dir with node_modules and emoji-test.txt>
//   npm i wordlist-english@2 cmu-pronouncing-dictionary@3 lucide-static @tabler/icons @zxcvbn-ts/language-common
//   curl -O https://unicode.org/Public/emoji/15.1/emoji-test.txt
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";

const src = path.resolve(process.argv[2] ?? ".");
const req = createRequire(path.join(src, "x.js"));
const out = (f, s) => {
  fs.writeFileSync(path.join("src/data", f), s);
  console.log(f, s.length);
};

// Words: SCOWL sizes 10-60, words common to all English plus US and UK spellings.
const wl = req("wordlist-english");
// Ordered by SCOWL size (10 = most common) and then A-Z, so a word's position says how common it is.
const set = new Set();
for (const t of [10, 20, 35, 40, 50, 55, 60]) {
  const tier = [];
  for (const v of ["english", "english/american", "english/british"]) for (const w of wl[`${v}/${t}`] ?? []) if (/^[a-z][a-z']*$/i.test(w) && !set.has(w)) tier.push(w);
  for (const w of tier.sort()) set.add(w);
}
const words = [...set];
out("words.txt", words.join("\n"));

// Rhymes: CMU Pronouncing Dictionary, words above only, grouped by the sounds from the last stressed vowel.
const cmu = req("cmu-pronouncing-dictionary");
const dict = cmu.dictionary ?? cmu;
const groups = new Map();
for (const w of words) {
  const p = dict[w.toLowerCase()];
  if (!p) continue;
  const ph = p.split(" ");
  const last = (re) => ph.findLastIndex((x) => re.test(x));
  let i = last(/1$/);
  if (i < 0) i = last(/2$/);
  if (i < 0) i = last(/\d$/);
  if (i < 0) continue;
  const key = ph.slice(i).join(" ").replace(/\d/g, "");
  const syl = Math.min(9, ph.filter((x) => /\d$/.test(x)).length);
  if (!groups.has(key)) groups.set(key, new Set());
  groups.get(key).add(w.toLowerCase() + syl);
}
out(
  "rhymes.txt",
  [...groups]
    .filter(([, v]) => v.size > 1)
    .map(([k, v]) => `${k}:${[...v].join(" ")}`)
    .join("\n"),
);

// Emoji: Unicode emoji-test.txt 15.1, fully-qualified, without skin-tone and hair variants.
const lines = [];
let group = "";
for (const l of fs.readFileSync(path.join(src, "emoji-test.txt"), "utf8").split("\n")) {
  const g = /^# group: (.+)$/.exec(l);
  if (g) group = g[1].trim();
  const m = /^([0-9A-F ]+);\s*fully-qualified\s*#\s*(\S+)\s+E[\d.]+\s+(.+)$/.exec(l);
  if (!m || group === "Component" || /1F3F[B-F]|1F9B[0-3]/.test(m[1])) continue;
  lines.push(`${m[2]}\t${m[3].trim()}\t${group}`);
}
out("emoji.txt", lines.join("\n"));

// Icons: [name, tags, inner SVG] per icon.
const toSvg = (nodes) =>
  nodes
    .map(([tag, attrs]) => `<${tag}${Object.entries(attrs).filter(([k]) => k !== "key").map(([k, v]) => ` ${k}="${v}"`).join("")}/>`)
    .join("");
const ln = req("lucide-static/icon-nodes.json");
const lt = req("lucide-static/tags.json");
out("lucide.json", JSON.stringify(Object.entries(ln).map(([n, nodes]) => [n, (lt[n] ?? []).join(" "), toSvg(nodes)])));
const tn = req("@tabler/icons/tabler-nodes-outline.json");
const ti = req("@tabler/icons/icons.json");
out("tabler.json", JSON.stringify(Object.entries(tn).map(([n, nodes]) => [n, (ti[n]?.tags ?? []).join(" "), toSvg(nodes)])));
