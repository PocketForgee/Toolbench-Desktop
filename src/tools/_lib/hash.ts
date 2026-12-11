// Message digests and HMAC over @noble/hashes (pure TS, audited), loaded only when a hash tool runs.
import { ToolError } from "../../core/types";

export type Algo = "md5" | "sha1" | "sha256" | "sha384" | "sha512" | "sha3-256" | "sha3-512" | "blake3";
export const ALGOS: [Algo, string][] = [
  ["md5", "MD5"],
  ["sha1", "SHA-1"],
  ["sha256", "SHA-256"],
  ["sha384", "SHA-384"],
  ["sha512", "SHA-512"],
  ["sha3-256", "SHA3-256"],
  ["sha3-512", "SHA3-512"],
  ["blake3", "BLAKE3"],
];

type Hash = ((m: Uint8Array) => Uint8Array) & { blockLen: number; outputLen: number; create: () => unknown };

export async function hasher(a: Algo): Promise<Hash> {
  switch (a) {
    case "md5":
    case "sha1":
      return (await import("@noble/hashes/legacy.js"))[a] as unknown as Hash;
    case "sha256":
    case "sha384":
    case "sha512":
      return (await import("@noble/hashes/sha2.js"))[a] as unknown as Hash;
    case "sha3-256":
      return (await import("@noble/hashes/sha3.js")).sha3_256 as unknown as Hash;
    case "sha3-512":
      return (await import("@noble/hashes/sha3.js")).sha3_512 as unknown as Hash;
    case "blake3":
      return (await import("@noble/hashes/blake3.js")).blake3 as unknown as Hash;
    default:
      throw new ToolError(`Unknown hash: ${String(a)}`);
  }
}

export const isAlgo = (a: unknown): a is Algo => ALGOS.some(([k]) => k === a);

export async function hmacOf(a: Algo, key: Uint8Array, msg: Uint8Array) {
  if (a === "blake3") throw new ToolError("BLAKE3 has its own keyed mode; pick a SHA hash for HMAC.");
  const { hmac } = await import("@noble/hashes/hmac.js");
  return hmac((await hasher(a)) as never, key, msg);
}

let table: Uint32Array | undefined;
/** CRC-32 (IEEE 802.3, as in zip and PNG). */
export function crc32(b: Uint8Array) {
  table ??= Uint32Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  let c = 0xffffffff;
  for (const x of b) c = table[(c ^ x) & 255]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
