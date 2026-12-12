// Helpers for inspect tools: read a ByteFile whole or in chunks.
import { ToolError, type ByteFile } from "./types";

/** An in-memory file: examples and tests. */
export const memFile = (name: string, bytes: Uint8Array | string): ByteFile => {
  const b = typeof bytes === "string" ? new TextEncoder().encode(bytes) : bytes;
  return { name, size: b.length, read: async (o, n) => b.slice(o, o + n) };
};

/** The whole file, refusing past `max` bytes. */
export async function readAll(f: ByteFile, max: number, what = "file"): Promise<Uint8Array> {
  const size = Number.isFinite(f.size) && f.size >= 0 ? Math.floor(f.size) : 0;
  if (size > max) throw new ToolError(`This ${what} is over ${Math.round(max / 1048576)} MB.`);
  const out = new Uint8Array(size);
  let at = 0;
  while (at < size) {
    const part = await f.read(at, Math.min(8 << 20, size - at));
    if (!part.length) break;
    out.set(part.subarray(0, size - at), at);
    at += part.length;
  }
  return at < size ? out.subarray(0, at) : out;
}

/** Every chunk in order, for hashing files of any size. */
export async function eachChunk(f: ByteFile, fn: (b: Uint8Array, done: number) => void, signal?: AbortSignal) {
  const size = Number.isFinite(f.size) && f.size >= 0 ? Math.floor(f.size) : 0;
  for (let at = 0; at < size;) {
    if (signal?.aborted) throw new DOMException("Cancelled", "AbortError");
    const part = await f.read(at, Math.min(8 << 20, size - at));
    if (!part.length) break;
    at += part.length;
    fn(part, at);
  }
}
