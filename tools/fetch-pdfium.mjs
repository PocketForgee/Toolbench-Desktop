// Downloads the pinned PDFium build (bblanchon/pdfium-binaries) to D:\dev\pdfium\<ver> (or $PDFIUM_HOME) and
// checks each archive's SHA-256. src-tauri/build.rs copies the library into the app; engine tests load it from there.
// Run: node tools/fetch-pdfium.mjs
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";

export const VERSION = "8179";
const SHA256 = {
  "android-arm64": "e74f8d3deb968dcf7e09a15152f19393df932ffc4e519149e61e8e0ee15c9753",
  "android-x64": "fd7f3afdae094549e77b44a95e88ff00cb59e84ba5eb5fc79470ccf10c85ccf9",
  "win-x64": "836a77c9053f624839c66010cddea7b675628a36b8831d2330178bb169d241b6",
};
const home = `${process.env.PDFIUM_HOME ?? "D:/dev/pdfium"}/${VERSION}`;
mkdirSync(home, { recursive: true });
for (const [name, sum] of Object.entries(SHA256)) {
  if (existsSync(`${home}/${name}/LICENSE`)) continue;
  const url = `https://github.com/bblanchon/pdfium-binaries/releases/download/chromium%2F${VERSION}/pdfium-${name}.tgz`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  const got = createHash("sha256").update(buf).digest("hex");
  if (got !== sum) throw new Error(`${name}: checksum ${got} is not the pinned ${sum}`);
  writeFileSync(`${home}/pdfium-${name}.tgz`, buf);
  mkdirSync(`${home}/${name}`, { recursive: true });
  execFileSync("tar", ["-xzf", `${home}/pdfium-${name}.tgz`, "-C", `${home}/${name}`]);
  console.log("PDFium", VERSION, name, "ok");
}
console.log("PDFium", VERSION, "ready in", home);
