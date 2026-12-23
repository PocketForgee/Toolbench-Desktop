import { invoke } from "@tauri-apps/api/core";

/** True inside the Tauri webview; false in a plain browser (vite dev, tests). */
export const inTauri = () => typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export const engineVersion = () => invoke<string>("engine_version");

/** Android bridge check: "android 15 (sdk 35)" on a phone, "desktop" elsewhere. */
export const ping = () => invoke<{ platform: string }>("plugin:toolkit|ping").then((r) => r.platform);

/**
 * A body for the raw-bytes commands (write_bytes_fd, write_cache). Desktop sends the bytes raw. Android's web view
 * can't pass a request body to the app, so Tauri posts JSON there, and a byte array would become a huge list of
 * numbers: base64 is sent instead, which the app decodes (body_bytes in src-tauri/src/jobs.rs).
 */
export function bytesBody(bytes: Uint8Array): Uint8Array | { b64: string } {
  if (!/Android/i.test(navigator.userAgent)) return bytes;
  return { b64: toBase64(bytes) };
}

export function toBase64(bytes: Uint8Array): string {
  const native = (bytes as Uint8Array & { toBase64?: () => string }).toBase64;
  if (native) return native.call(bytes);
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

/** Any output a tool makes, as the bytes to write: bytes, a Blob or File, a data: or blob: URL, or text. */
export async function toBytes(data: Uint8Array | ArrayBuffer | Blob | string): Promise<Uint8Array> {
  if (data instanceof Uint8Array) return data;
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  if (data instanceof Blob) return new Uint8Array(await data.arrayBuffer());
  if (/^(data|blob):/.test(data)) return new Uint8Array(await (await fetch(data)).arrayBuffer());
  return new TextEncoder().encode(data);
}
