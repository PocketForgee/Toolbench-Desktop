// Key pairs from WebCrypto, written out as PEM, PKCS#1 and OpenSSH. Private keys never leave the device.
import { ToolError } from "../../core/types";
import { base64Decode, base64Encode, utf8 } from "./codec";
import { randomBytes } from "./random";

export const pem = (label: string, der: Uint8Array) =>
  `-----BEGIN ${label}-----\n${base64Encode(der)
    .match(/.{1,64}/g)!
    .join("\n")}\n-----END ${label}-----`;

/** The contents of a DER TLV at off: [tag, start of value, end of value]. */
function tlv(b: Uint8Array, off: number): [number, number, number] {
  const tag = b[off]!;
  let len = b[off + 1]!,
    p = off + 2;
  if (len & 0x80) {
    const n = len & 0x7f;
    len = 0;
    for (let i = 0; i < n; i++) len = len * 256 + b[p++]!;
  }
  return [tag, p, p + len];
}

/** PKCS#8 → PKCS#1: the OCTET STRING after the version and algorithm. */
export function pkcs1Private(pkcs8: Uint8Array) {
  const [, s] = tlv(pkcs8, 0);
  const [, , vEnd] = tlv(pkcs8, s);
  const [, , aEnd] = tlv(pkcs8, vEnd);
  const [tag, start, end] = tlv(pkcs8, aEnd);
  if (tag !== 0x04) throw new ToolError("Unexpected key format.");
  return pkcs8.slice(start, end);
}

/** SPKI → PKCS#1 public: the BIT STRING after the algorithm, minus its unused-bits byte. */
export function pkcs1Public(spki: Uint8Array) {
  const [, s] = tlv(spki, 0);
  const [, , aEnd] = tlv(spki, s);
  const [tag, start, end] = tlv(spki, aEnd);
  if (tag !== 0x03) throw new ToolError("Unexpected key format.");
  return spki.slice(start + 1, end);
}

const b64u = (s: string) => base64Decode(s);

// SSH wire format (RFC 4251): uint32 length-prefixed strings and mpints.
const u32 = (n: number) => Uint8Array.of(n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255);
const cat = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) out.set(p, (o += p.length) - p.length);
  return out;
};
const str = (b: Uint8Array | string) => {
  const v = typeof b === "string" ? utf8(b) : b;
  return cat(u32(v.length), v);
};
const mpint = (b: Uint8Array) => {
  let i = 0;
  while (i < b.length - 1 && b[i] === 0) i++;
  const v = b.slice(i);
  return str(v[0]! & 0x80 ? cat(Uint8Array.of(0), v) : v);
};

export type SshKey = { publicLine: string; privatePem: string; fingerprint: string };

/** OpenSSH public line and "openssh-key-v1" private key (unencrypted), as ssh-keygen writes them. */
export async function sshKey(type: "ed25519" | "rsa", comment: string, rsaBits = 4096): Promise<SshKey> {
  let pub: Uint8Array<ArrayBuffer>, priv: Uint8Array<ArrayBuffer>, name: string;
  if (type === "ed25519") {
    const k = (await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]).catch(() => {
      throw new ToolError("This device's web view can't make Ed25519 keys yet; pick RSA.");
    })) as CryptoKeyPair;
    const j = await crypto.subtle.exportKey("jwk", k.privateKey);
    const x = b64u(j.x!),
      d = b64u(j.d!);
    name = "ssh-ed25519";
    pub = cat(str(name), str(x));
    priv = cat(str(name), str(x), str(cat(d, x)));
  } else {
    const k = await crypto.subtle.generateKey(
      { name: "RSASSA-PKCS1-v1_5", modulusLength: rsaBits, publicExponent: Uint8Array.of(1, 0, 1), hash: "SHA-256" },
      true,
      ["sign", "verify"],
    );
    const j = await crypto.subtle.exportKey("jwk", k.privateKey);
    const [n, e, d, p, q, qi] = [j.n, j.e, j.d, j.p, j.q, j.qi].map((v) => b64u(v!));
    name = "ssh-rsa";
    pub = cat(str(name), mpint(e!), mpint(n!));
    priv = cat(str(name), mpint(n!), mpint(e!), mpint(d!), mpint(qi!), mpint(p!), mpint(q!));
  }
  const check = randomBytes(4);
  let section = cat(check, check, priv, str(comment));
  const pad = (8 - (section.length % 8)) % 8;
  section = cat(
    section,
    Uint8Array.from({ length: pad }, (_, i) => i + 1),
  );
  const blob = cat(utf8("openssh-key-v1\0"), str("none"), str("none"), str(""), u32(1), str(pub), str(section));
  const sha = new Uint8Array(await crypto.subtle.digest("SHA-256", pub));
  return {
    publicLine: `${name} ${base64Encode(pub)}${comment ? " " + comment : ""}`,
    privatePem: `-----BEGIN OPENSSH PRIVATE KEY-----\n${base64Encode(blob)
      .match(/.{1,70}/g)!
      .join("\n")}\n-----END OPENSSH PRIVATE KEY-----`,
    fingerprint: `SHA256:${base64Encode(sha).replace(/=+$/, "")}`,
  };
}
