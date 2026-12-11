#!/usr/bin/env node
// Prints the size of every built APK/AAB and fails when one is over budget.
// Usage: node scripts/size-report.mjs [--max-mb 32]
// Budget: Play download (arm64) ≤ 32 MB (build-plan/00-RULES.md §7). Phase 1 gate uses --max-mb 12.
import { fileURLToPath } from "node:url";
import { readdirSync, statSync, existsSync } from "node:fs";
import { join, relative } from "node:path";

const root = fileURLToPath(new URL("..", import.meta.url));
const outputs = join(root, "src-tauri/gen/android/app/build/outputs");
const i = process.argv.indexOf("--max-mb");
const maxMb = i > 0 ? Number(process.argv[i + 1]) : 32;

const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : /\.(apk|aab)$/.test(e.name) ? [join(dir, e.name)] : [],
  );

if (!existsSync(outputs)) {
  console.error(`No build outputs at ${relative(root, outputs)}. Run: pnpm tauri android build --apk --target aarch64`);
  process.exit(1);
}
const files = walk(outputs);
if (!files.length) {
  console.error("No .apk or .aab found.");
  process.exit(1);
}

let failed = false;
for (const f of files) {
  const mb = statSync(f).size / 1024 / 1024;
  // Only the release arm64 (or single-ABI) package is what a phone downloads; debug builds carry symbols.
  const gated = /release/.test(f) && !/universal/.test(f);
  const over = gated && mb > maxMb;
  failed ||= over;
  console.log(`${over ? "FAIL" : gated ? "ok  " : "info"}  ${mb.toFixed(2).padStart(7)} MB  ${relative(root, f)}`);
}
console.log(`Budget: ${maxMb} MB per release package.`);
process.exit(failed ? 1 : 0);
