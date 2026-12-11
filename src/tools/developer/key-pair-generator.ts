import { ToolError, type ToolDef } from "../../core/types";
import { pem } from "../_lib/keys";

const ALGS = {
  p256: { name: "ECDSA", namedCurve: "P-256" },
  p384: { name: "ECDSA", namedCurve: "P-384" },
  ed25519: { name: "Ed25519" },
  x25519: { name: "X25519" },
  rsa: { name: "RSA-PSS", modulusLength: 2048, publicExponent: Uint8Array.of(1, 0, 1), hash: "SHA-256" },
} as const;
type Opt = { alg: keyof typeof ALGS; format: "pem" | "jwk" };

const def: ToolDef<null, string, Opt> = {
  id: "key-pair-generator",
  name: "Key Pair Generator",
  category: "Developer",
  template: "generator",
  keywords: ["key pair", "public key", "private key", "ecdsa", "ed25519", "x25519", "jwk", "pem"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Public and private keys for signing (ECDSA, Ed25519, RSA) or key exchange (X25519), as PEM or JWK. Made on this device.",
  options: {
    defaults: { alg: "p256", format: "pem" },
    fields: [
      {
        key: "alg",
        label: "Algorithm",
        type: "select",
        choices: [
          ["p256", "ECDSA P-256 (ES256)"],
          ["p384", "ECDSA P-384 (ES384)"],
          ["ed25519", "Ed25519 (EdDSA)"],
          ["x25519", "X25519 (key exchange)"],
          ["rsa", "RSA 2048 (PS256)"],
        ],
      },
      {
        key: "format",
        label: "Format",
        type: "segmented",
        choices: [
          ["pem", "PEM"],
          ["jwk", "JWK"],
        ],
      },
    ],
  },
  async run(_, o) {
    const alg = Object.hasOwn(ALGS, o.alg) ? o.alg : "p256";
    const usages: KeyUsage[] = alg === "x25519" ? ["deriveBits"] : ["sign", "verify"];
    const k = (await crypto.subtle.generateKey(ALGS[alg], true, usages).catch(() => {
      throw new ToolError("This device's web view can't make this kind of key yet; pick ECDSA or RSA.");
    })) as CryptoKeyPair;
    if (o.format === "jwk") {
      const [pub, priv] = await Promise.all([
        crypto.subtle.exportKey("jwk", k.publicKey),
        crypto.subtle.exportKey("jwk", k.privateKey),
      ]);
      for (const j of [pub, priv]) {
        delete j.key_ops;
        delete j.ext;
      }
      return `Public key\n${JSON.stringify(pub, null, 2)}\n\nPrivate key\n${JSON.stringify(priv, null, 2)}\n`;
    }
    const pub = new Uint8Array(await crypto.subtle.exportKey("spki", k.publicKey));
    const priv = new Uint8Array(await crypto.subtle.exportKey("pkcs8", k.privateKey));
    return `${pem("PUBLIC KEY", pub)}\n\n${pem("PRIVATE KEY", priv)}\n`;
  },
  examples: [
    {
      name: "ECDSA P-256 PEM",
      input: null,
      expect: (s) =>
        s.startsWith("-----BEGIN PUBLIC KEY-----\nMFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE") &&
        s.includes("-----BEGIN PRIVATE KEY-----"),
    },
    {
      name: "edge: Ed25519 as JWK",
      input: null,
      opts: { alg: "ed25519", format: "jwk" },
      expect: (s) => s.includes('"crv": "Ed25519"') && s.includes('"d": "') && !s.includes("key_ops"),
    },
    {
      name: "edge: X25519 PEM",
      input: null,
      opts: { alg: "x25519" },
      expect: (s) => s.startsWith("-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VuAyEA"),
    },
  ],
};
export default def;
