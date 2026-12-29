// The Windows installer, built fast: `pnpm build:windows` leaves it in out/.
// Tauri calls this back with --parts for what goes into the app: the type check, the pages and the Explorer menu
// extension, all at once. Numbers and reasons: context/DECISIONS.md, "Windows builds".
import { spawn } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { availableParallelism, freemem } from "node:os";
import path from "node:path";
import process from "node:process";

const root = path.resolve(import.meta.dirname, "..");
const target = process.env.CARGO_TARGET_DIR ?? path.join(root, "target");
const began = Date.now();
const secs = (t) => `${Math.round((Date.now() - t) / 1000)}s`;

function run(name, command) {
  const t = Date.now();
  return new Promise((done, fail) =>
    spawn(command, { cwd: root, stdio: "inherit", shell: true }).on("exit", (code) => {
      console.log(`[build] ${name}: ${code ? "failed" : "done"} in ${secs(t)}`);
      if (code) fail(new Error(name));
      else done();
    }),
  );
}

// The licences ask that this goes with the app, and Settings doesn't show it on Windows.
function notices() {
  const list = JSON.parse(readFileSync(path.join(root, "src/data/licences.json"), "utf8"));
  const lgpl = readFileSync(path.join(root, "third_party/ffmpeg/COPYING.LGPLv2.1"), "utf8");
  return [
    "Toolbench uses the open-source software listed here.",
    "",
    "FFmpeg and LAME are under the LGPL. FFmpeg, with LAME inside it, is separate DLL files here that can be replaced.",
    "Their source is at https://ffmpeg.org and https://lame.sourceforge.io. The LGPL is at the end of this file.",
    "",
    ...list.map((x) => `${x.name} ${x.version}: ${x.licence}`),
    "",
    lgpl,
  ].join("\n");
}

// Thin LTO works on every core and reaches nearly the size of one-core "fat" LTO, which took 6 of the 8 minutes.
// Set here and not in Cargo.toml, so the Android build stays as it is.
process.env.CARGO_PROFILE_RELEASE_LTO ??= "thin";
process.env.CARGO_PROFILE_RELEASE_CODEGEN_UNITS ??= "16";
// About 0.8 GB for each job: a build on this 16 GB machine was once stopped for want of memory.
process.env.CARGO_BUILD_JOBS ??= String(
  Math.max(2, Math.min(availableParallelism() - 2, Math.floor(freemem() / 2 ** 30 / 0.8))),
);

try {
  if (process.argv.includes("--parts")) {
    await Promise.all([
      run("types", "pnpm exec tsc -p tsconfig.json"),
      run("pages", "pnpm exec vite build"),
      run("Explorer menu", "cargo build --release -p toolbench-menu"),
    ]);
    const bin = path.join(root, "src-tauri/win-bin");
    mkdirSync(bin, { recursive: true });
    copyFileSync(path.join(target, "release/toolbench_menu.dll"), path.join(bin, "toolbench-menu.dll"));
    writeFileSync(path.join(bin, "THIRD-PARTY-NOTICES.txt"), notices());
  } else {
    console.log(`[build] ${process.env.CARGO_BUILD_JOBS} jobs`);
    await run("app and installer", "pnpm tauri build");
    const { version } = JSON.parse(readFileSync(path.join(root, "src-tauri/tauri.conf.json"), "utf8"));
    const name = `Toolbench_${version}_x64-setup.exe`;
    const out = path.join(root, "out", name);
    mkdirSync(path.dirname(out), { recursive: true });
    copyFileSync(path.join(target, "release/bundle/nsis", name), out);
    console.log(`[build] ${out}: ${(statSync(out).size / 2 ** 20).toFixed(1)} MB in ${secs(began)}`);
  }
} catch (e) {
  console.error(`[build] stopped: ${e.message}`);
  process.exit(1);
}
