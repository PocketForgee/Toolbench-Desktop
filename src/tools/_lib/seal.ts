// Password encryption for Encrypt Text / Decrypt Text: AES-256-GCM, key from PBKDF2-SHA256.
// Format: "UTK1." + base64url(salt 16 | iv 12 | ciphertext and 16-byte tag).
import { ToolError } from "../../core/types";
import { base64Decode, base64Encode, fromUtf8, utf8 } from "./codec";

// OWASP Password Storage Cheat Sheet (2023) minimum for PBKDF2-HMAC-SHA256.
const ITERATIONS = 600_000;
const PREFIX = "UTK1.";

async function key(password: string, salt: Uint8Array<ArrayBuffer>, use: KeyUsage) {
  const base = await crypto.subtle.importKey("raw", utf8(password), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: ITERATIONS },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    [use],
  );
}

export async function seal(text: string, password: string): Promise<string> {
  if (!password) throw new ToolError("Enter a password to lock the text with.");
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await key(password, salt, "encrypt"), utf8(text)),
  );
  const all = new Uint8Array(28 + ct.length);
  all.set(salt);
  all.set(iv, 16);
  all.set(ct, 28);
  return PREFIX + base64Encode(all, true);
}

export async function open(blob: string, password: string): Promise<string> {
  const s = blob.trim();
  if (!s.startsWith(PREFIX)) throw new ToolError("This isn't locked text from Encrypt Text: it starts with UTK1.");
  if (!password) throw new ToolError("Enter the password the text was locked with.");
  const all = base64Decode(s.slice(PREFIX.length));
  if (all.length < 44) throw new ToolError("This locked text is cut short. Copy all of it.");
  try {
    const pt = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: all.slice(16, 28) },
      await key(password, all.slice(0, 16), "decrypt"),
      all.slice(28),
    );
    return fromUtf8(new Uint8Array(pt));
  } catch {
    throw new ToolError("Wrong password, or the locked text was changed.");
  }
}
