import { eachChunk, memFile } from "../../core/bytes";
import { ToolError, type ByteFile, type Stat, type ToolDef } from "../../core/types";

type Opt = { compare: string };

const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");

const def: ToolDef<ByteFile, Stat[], Opt> = {
  id: "file-hash-checksum",
  name: "File Hash / Checksum",
  category: "Developer",
  template: "inspect",
  keywords: ["checksum", "sha256 file", "md5 file", "verify download", "file hash", "crc32", "blake3"],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Works out a file's MD5, SHA-1, SHA-256, SHA-512, BLAKE3 and CRC32 in one pass, for files of any size. Paste the checksum from a download page to check the file arrived intact.",
  inspect: { accept: [], exts: [], hint: "Any file, any size. It's read on this phone in pieces." },
  options: {
    defaults: { compare: "" },
    fields: [
      { key: "compare", label: "Expected checksum (optional)", type: "text", placeholder: "Paste a hash to compare" },
    ],
  },
  async run(f, o, ctx) {
    const [{ md5, sha1 }, { sha256, sha512 }, { blake3 }] = await Promise.all([
      import("@noble/hashes/legacy.js"),
      import("@noble/hashes/sha2.js"),
      import("@noble/hashes/blake3.js"),
    ]);
    const hs = {
      MD5: md5.create(),
      "SHA-1": sha1.create(),
      "SHA-256": sha256.create(),
      "SHA-512": sha512.create(),
      BLAKE3: blake3.create(),
    };
    let crc = 0xffffffff;
    const size = Number.isFinite(f.size) && f.size > 0 ? f.size : 0;
    await eachChunk(
      f,
      (b, done) => {
        for (const h of Object.values(hs)) h.update(b);
        for (let i = 0; i < b.length; i++) crc = CRC[(crc ^ b[i]!) & 255]! ^ (crc >>> 8);
        if (size > 32 << 20) ctx.progress(done / size);
      },
      ctx.signal,
    );
    const out: Stat[] = Object.entries(hs).map(([label, h]) => ({ label, value: hex(h.digest()) }));
    out.push({ label: "CRC32", value: ((crc ^ 0xffffffff) >>> 0).toString(16).padStart(8, "0") });
    const want =
      (typeof o.compare === "string" ? o.compare : "")
        .trim()
        .toLowerCase()
        .replace(/^(sha\d+|md5|blake3|crc32)[:=]\s*/, "")
        .split(/\s+/)[0] ?? "";
    if (want) {
      if (!/^[0-9a-f]+$/.test(want)) throw new ToolError("The expected checksum should be hex: 0–9 and a–f.");
      const hit = out.find((s) => s.value === want);
      const sameLen = out.find((s) => s.value.length === want.length);
      out.unshift({
        label: "Compared",
        value: hit
          ? `Match (${hit.label})`
          : sameLen
            ? `No match: the ${sameLen.label} is different`
            : "No match: that isn't a length any of these hashes has",
      });
    }
    return out;
  },
  examples: [
    {
      name: "the word abc",
      input: memFile("abc.txt", "abc"),
      expect: (r) =>
        r.find((s) => s.label === "SHA-256")!.value ===
          "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad" &&
        r.find((s) => s.label === "MD5")!.value === "900150983cd24fb0d6963f7d28e17f72" &&
        r.find((s) => s.label === "CRC32")!.value === "352441c2",
    },
    {
      name: "edge: compare a pasted checksum",
      input: memFile("abc.txt", "abc"),
      opts: { compare: "SHA256: BA7816BF8F01CFEA414140DE5DAE2223B00361A396177A9CB410FF61F20015AD  abc.txt" },
      expect: (r) => r[0]!.value === "Match (SHA-256)",
    },
    {
      name: "edge: empty file",
      input: memFile("e", ""),
      expect: (r) => r.find((s) => s.label === "SHA-1")!.value === "da39a3ee5e6b4b0d3255bfef95601890afd80709",
    },
    { name: "invalid: not hex", input: memFile("a", "a"), opts: { compare: "nope!" }, error: "should be hex" },
  ],
};
export default def;
