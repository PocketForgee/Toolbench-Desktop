import { ToolError, type ToolDef } from "../../core/types";
import { base32Decode, base32Encode } from "../_lib/codec";
import { hmacOf, type Algo } from "../_lib/hash";
import { int, randomBytes } from "../_lib/random";

type Opt = { secret: string; digits: number; period: number; algo: "sha1" | "sha256" | "sha512"; label: string };

/** RFC 6238 TOTP (RFC 4226 HOTP over the time step). */
export async function totp(secret: Uint8Array, unixSeconds: number, digits = 6, period = 30, algo: Algo = "sha1") {
  const counter = Math.floor(unixSeconds / period);
  const msg = new Uint8Array(8);
  new DataView(msg.buffer).setBigUint64(0, BigInt(counter));
  const mac = await hmacOf(algo, secret, msg);
  const off = mac[mac.length - 1]! & 15;
  const bin = ((mac[off]! & 0x7f) << 24) | (mac[off + 1]! << 16) | (mac[off + 2]! << 8) | mac[off + 3]!;
  return String(bin % 10 ** digits).padStart(digits, "0");
}

/** Accepts the secret as apps show it (spaces, small letters) or a whole otpauth:// link. */
export function readSecret(s: string): { key: Uint8Array; params: URLSearchParams } {
  let text = s.trim();
  let params = new URLSearchParams();
  if (/^otpauth:/i.test(text)) {
    try {
      params = new URL(text).searchParams;
    } catch {
      throw new ToolError("This otpauth:// link is broken.");
    }
    text = params.get("secret") ?? "";
  }
  const clean = text.replace(/[\s-]/g, "").toUpperCase();
  if (!/^[A-Z2-7]+=*$/.test(clean)) throw new ToolError("The secret should be Base32: letters A–Z and digits 2–7.");
  const key = base32Decode(clean);
  if (key.length < 10) throw new ToolError("This secret is too short; real ones are at least 16 characters.");
  return { key, params };
}

const group = (c: string) =>
  c.length === 6 ? `${c.slice(0, 3)} ${c.slice(3)}` : c.length === 8 ? `${c.slice(0, 4)} ${c.slice(4)}` : c;

const def: ToolDef<null, string, Opt> = {
  id: "2fa-code-generator-totp",
  name: "2FA Code Generator (TOTP)",
  category: "Developer",
  template: "generator",
  keywords: ["2fa", "totp", "otp", "authenticator", "one-time password", "google authenticator", "otpauth"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "The 6-digit code an authenticator app shows, from its secret or otpauth:// link. Leave the secret empty to make a new one for testing.",
  options: {
    defaults: { secret: "", digits: 6, period: 30, algo: "sha1", label: "" },
    fields: [
      {
        key: "secret",
        label: "Secret",
        type: "text",
        placeholder: "JBSW Y3DP EHPK 3PXP",
        hint: "Or paste an otpauth:// link",
      },
      {
        key: "digits",
        label: "Digits",
        type: "segmented",
        choices: [
          [6, "6"],
          [8, "8"],
        ],
      },
      {
        key: "period",
        label: "New code every",
        type: "segmented",
        choices: [
          [30, "30 s"],
          [60, "60 s"],
        ],
      },
      {
        key: "algo",
        label: "Hash",
        type: "segmented",
        choices: [
          ["sha1", "SHA-1"],
          ["sha256", "SHA-256"],
          ["sha512", "SHA-512"],
        ],
      },
      { key: "label", label: "Account name (new secrets)", type: "text", placeholder: "me@example.com" },
    ],
  },
  async run(_, o) {
    const secret = typeof o.secret === "string" ? o.secret : "";
    const label = (typeof o.label === "string" && o.label.trim()) || "Test account";
    if (!secret.trim()) {
      const s = base32Encode(randomBytes(20)).replace(/=+$/, "");
      return `Secret: ${s.match(/.{1,4}/g)!.join(" ")}\n\notpauth://totp/${encodeURIComponent(label)}?secret=${s}&issuer=Test`;
    }
    const { key, params } = readSecret(secret);
    // A link's own settings win over the switches.
    const digits = int(params.get("digits") ?? o.digits, 6, 8, 6);
    const period = int(params.get("period") ?? o.period, 15, 120, 30);
    const a = (params.get("algorithm") ?? o.algo).toString().toLowerCase().replace("-", "");
    const algo: Algo = a === "sha256" || a === "sha512" ? a : "sha1";
    const now = Date.now() / 1000;
    const left = Math.ceil(period - (now % period));
    const code = await totp(key, now, digits, period, algo);
    const next = await totp(key, now + period, digits, period, algo);
    return `${group(code)}\nValid for ${left} more second${left === 1 ? "" : "s"}. Next: ${group(next)}`;
  },
  examples: [
    {
      name: "a code from a secret",
      input: null,
      opts: { secret: "JBSW Y3DP EHPK 3PXP" },
      expect: (s) => /^\d{3} \d{3}\nValid for \d+ more seconds?\. Next: \d{3} \d{3}$/.test(s),
    },
    {
      name: "edge: an otpauth link sets 8 digits",
      input: null,
      opts: { secret: "otpauth://totp/x?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ&digits=8&algorithm=SHA256" },
      expect: (s) => /^\d{4} \d{4}\n/.test(s),
    },
    {
      name: "edge: empty makes a new secret",
      input: null,
      expect: (s) => /^Secret: ([A-Z2-7]{4} ){7}[A-Z2-7]{4}\n\notpauth:\/\/totp\//.test(s),
    },
    { name: "invalid: not Base32", input: null, opts: { secret: "hello 1189" }, error: "Base32" },
  ],
};
export default def;
