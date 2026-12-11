import type { ToolDef } from "../../core/types";
import { pem, pkcs1Private, pkcs1Public } from "../_lib/keys";

type Opt = { bits: "2048" | "3072" | "4096"; format: "pkcs8" | "pkcs1" };

const def: ToolDef<null, string, Opt> = {
  id: "rsa-key-generator",
  name: "RSA Key Generator",
  category: "Developer",
  template: "generator",
  keywords: ["rsa", "rsa key", "private key", "public key", "pem", "pkcs8", "pkcs1", "openssl genrsa"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    'An RSA key pair as PEM, made on this device. PKCS#8 suits most libraries; PKCS#1 is the older "BEGIN RSA PRIVATE KEY" form.',
  options: {
    defaults: { bits: "2048", format: "pkcs8" },
    fields: [
      {
        key: "bits",
        label: "Size",
        type: "segmented",
        choices: [
          ["2048", "2048"],
          ["3072", "3072"],
          ["4096", "4096"],
        ],
      },
      {
        key: "format",
        label: "Format",
        type: "segmented",
        choices: [
          ["pkcs8", "PKCS#8"],
          ["pkcs1", "PKCS#1"],
        ],
      },
    ],
  },
  async run(_, o) {
    const bits = o.bits === "3072" ? 3072 : o.bits === "4096" ? 4096 : 2048;
    const k = await crypto.subtle.generateKey(
      { name: "RSASSA-PKCS1-v1_5", modulusLength: bits, publicExponent: Uint8Array.of(1, 0, 1), hash: "SHA-256" },
      true,
      ["sign", "verify"],
    );
    const priv = new Uint8Array(await crypto.subtle.exportKey("pkcs8", k.privateKey));
    const pub = new Uint8Array(await crypto.subtle.exportKey("spki", k.publicKey));
    return o.format === "pkcs1"
      ? `${pem("RSA PUBLIC KEY", pkcs1Public(pub))}\n\n${pem("RSA PRIVATE KEY", pkcs1Private(priv))}\n`
      : `${pem("PUBLIC KEY", pub)}\n\n${pem("PRIVATE KEY", priv)}\n`;
  },
  examples: [
    {
      name: "2048-bit PKCS#8",
      input: null,
      expect: (s) =>
        s.startsWith("-----BEGIN PUBLIC KEY-----\nMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA") &&
        s.includes("-----BEGIN PRIVATE KEY-----\nMIIE"),
    },
    {
      name: "edge: PKCS#1",
      input: null,
      opts: { format: "pkcs1" },
      expect: (s) =>
        s.startsWith("-----BEGIN RSA PUBLIC KEY-----\nMIIBCgKCAQEA") &&
        s.includes("-----BEGIN RSA PRIVATE KEY-----\nMIIE") &&
        s.includes("IDAQAB\n-----END RSA PUBLIC KEY-----"),
    },
    {
      name: "edge: 4096 bits",
      input: null,
      opts: { bits: "4096" },
      expect: (s) => s.startsWith("-----BEGIN PUBLIC KEY-----\nMIICIjANBgkqhkiG9w0BAQEFAAOCAg8AMIICCgKCAgEA"),
    },
  ],
};
export default def;
