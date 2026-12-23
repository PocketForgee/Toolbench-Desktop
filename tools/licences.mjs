// Writes src/data/licences.json, the Settings → Licences list (PHASE-10 step 8): every production npm package and
// Rust crate the app ships, with its licence, plus the native libraries built or fetched outside the package
// managers. Fails on a GPL or AGPL licence (LGPL is allowed: FFmpeg is linked as a separate library).
// Run: node tools/licences.mjs
import { execSync } from "node:child_process";
import { writeFileSync } from "node:fs";

const sh = (c) => execSync(c, { encoding: "utf8", maxBuffer: 64 << 20, stdio: ["ignore", "pipe", "ignore"] });
// Packages whose package.json lacks a licence field; checked by hand against their licence file.
const KNOWN = { khroma: "MIT" };

const list = [];
for (const [lic, pkgs] of Object.entries(JSON.parse(sh("pnpm licenses list --prod --json"))))
  for (const p of pkgs) for (const v of p.versions) list.push({ name: p.name, version: v, licence: lic === "Unknown" ? (KNOWN[p.name] ?? lic) : lic, kind: "js" });

// Rust: what each app links (the app crate and everything it depends on, for that target). A crate only the Windows
// app has is marked, so the Android list stays what Android ships.
const crates = (target) => {
  const meta = JSON.parse(sh(`cargo metadata --format-version 1 --manifest-path src-tauri/Cargo.toml --filter-platform ${target}`));
  const byId = new Map(meta.packages.map((p) => [p.id, p]));
  const seen = new Set();
  const walk = (id) => {
    if (seen.has(id)) return;
    seen.add(id);
    const node = meta.resolve.nodes.find((n) => n.id === id);
    for (const d of node?.deps ?? []) if (d.dep_kinds.some((k) => k.kind === null)) walk(d.pkg);
  };
  walk(meta.resolve.root);
  return [...seen].map((id) => byId.get(id)).filter((p) => p.source);
};
const android = crates("aarch64-linux-android");
const has = new Set(android.map((p) => p.id));
const entry = (p) => ({ name: p.name, version: p.version, licence: p.license ?? (p.license_file ? "see licence file" : "Unknown"), kind: "rust" });
list.push(...android.map(entry));
for (const p of crates("x86_64-pc-windows-msvc")) if (!has.has(p.id)) list.push({ ...entry(p), only: "windows" });

list.push(
  { name: "FFmpeg", version: "7.1.1", licence: "LGPL-2.1-or-later", kind: "native" },
  { name: "LAME", version: "3.100", licence: "LGPL-2.0-or-later", kind: "native" },
  { name: "Opus", version: "1.5.2", licence: "BSD-3-Clause", kind: "native" },
  { name: "FreeType", version: "2.13.3", licence: "FTL", kind: "native" },
  { name: "libvpx", version: "1.15.0", licence: "BSD-3-Clause", kind: "native" },
  { name: "dav1d", version: "1.5.1", licence: "BSD-2-Clause", kind: "native" },
  { name: "PDFium", version: "chromium/8179", licence: "BSD-3-Clause AND Apache-2.0", kind: "native" },
  { name: "SQLite", version: "bundled", licence: "Public domain", kind: "native" },
  { name: "UnRAR", version: "bundled", licence: "UnRAR licence (extract only)", kind: "native" },
  { name: "Inter", version: "4", licence: "OFL-1.1", kind: "font" },
  { name: "Caveat", version: "bundled", licence: "OFL-1.1", kind: "font" },
  { name: "Lucide icons", version: "bundled", licence: "ISC", kind: "data" },
);

const dedup = [...new Map(list.map((x) => [`${x.kind}:${x.name}@${x.version}`, x])).values()].sort(
  (a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name),
);
const gpl = dedup.filter((x) => /(^|[^L])GPL/.test(x.licence) && !/ OR /.test(x.licence));
if (gpl.length) {
  console.error("GPL licences found:", gpl);
  process.exit(1);
}
const unknown = dedup.filter((x) => x.licence === "Unknown");
writeFileSync("src/data/licences.json", JSON.stringify(dedup) + "\n");
console.log(`${dedup.length} entries; unknown: ${unknown.map((x) => x.name).join(", ") || "none"}`);
