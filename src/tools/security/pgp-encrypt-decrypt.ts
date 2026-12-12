import { ToolError, type ToolDef } from "../../core/types";
import { decrypt, describeKey, encryptTo, encryptWithPassword, readKeys } from "../_lib/pgp";

type Opt = { mode: "key" | "password"; keys: string; passphrase: string };

const def: ToolDef<string, string, Opt> = {
  id: "pgp-encrypt-decrypt",
  name: "PGP Encrypt / Decrypt",
  category: "Security",
  template: "text",
  keywords: [
    "pgp encrypt",
    "gpg decrypt",
    "openpgp message",
    "encrypt with public key",
    "decrypt pgp message",
    "pgp online offline",
  ],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Encrypts text to someone's PGP public key (or with a password), and decrypts PGP messages with your private key. Paste a message starting with -----BEGIN PGP MESSAGE----- to decrypt it. Works with GnuPG, Proton and Thunderbird; RSA and Curve25519 keys.",
  options: {
    defaults: { mode: "key", keys: "", passphrase: "" },
    fields: [
      {
        key: "mode",
        label: "Lock with",
        type: "segmented",
        choices: [
          ["key", "PGP key"],
          ["password", "Password"],
        ],
      },
      {
        key: "keys",
        label: "Key",
        type: "text",
        multiline: true,
        placeholder: "To encrypt: their public key. To decrypt: your private key.",
        hint: "Paste one or more key blocks",
      },
      { key: "passphrase", label: "Passphrase or password", type: "text", secret: true },
    ],
  },
  async run(input, o) {
    const text = input;
    if (!text.trim()) return "";
    const pass = String(o.passphrase ?? "");
    const keys = String(o.keys ?? "").trim() ? readKeys(String(o.keys)) : [];
    if (/-----BEGIN PGP MESSAGE-----/.test(text)) {
      const secret = keys.filter((k) => k.primary.secret || k.subs.some((s) => s.key.secret));
      if (!secret.length && !pass)
        throw new ToolError("To decrypt, paste your private key or type the message's password.");
      const m = await decrypt(text, secret, pass);
      if (m.binary)
        return `This message holds a file${m.name ? ` (${m.name})` : ""} of ${m.bytes.toLocaleString("en-US")} bytes, not text.`;
      const note = m.signedBy.length ? `\n\n— Signed by key ${m.signedBy.join(", ")} (signature not checked).` : "";
      return m.text + note;
    }
    if (o.mode === "password") return encryptWithPassword(text, pass);
    const pub = keys.filter((k) => !k.primary.secret);
    if (!pub.length)
      throw new ToolError(
        keys.length
          ? "That's a private key. To encrypt, paste the reader's public key."
          : "Paste the public key of whoever should read it.",
      );
    return encryptTo(text, pub);
  },
  preview: (out, o) => {
    if (!out.startsWith("-----BEGIN PGP MESSAGE-----")) return [];
    const keys =
      o.mode === "key" && String(o.keys ?? "").trim() ? readKeys(String(o.keys)).filter((k) => !k.primary.secret) : [];
    return [{ style: {}, label: keys.length ? `For ${keys.map(describeKey).join(", ")}` : "Locked with a password" }];
  },
  examples: [
    {
      name: "a password-locked message opens with the same password",
      input: "meet at 6",
      opts: { mode: "password", passphrase: "tiger" },
      expect: (o: unknown) =>
        String(o).startsWith("-----BEGIN PGP MESSAGE-----\n\n") &&
        String(o).trimEnd().endsWith("-----END PGP MESSAGE-----"),
    },
    {
      name: "edge: a message GnuPG locked with a password (gpg -c) decrypts",
      input:
        "-----BEGIN PGP MESSAGE-----\n\njA0ECQMICE6yutHYNL7q0koB4qBOiXwjES3EGKUWNTpLOfN/1GgjCnK1QTGAMyeC\n/4goN2qGCVMKiHdwuOyyftMTdPPu3ekOjl+nPVKmJhpyhERHz4ngAXz3Qw==\n=DEsF\n-----END PGP MESSAGE-----\n",
      opts: { passphrase: "pw2" },
      expect: "secret note from gpg\n",
    },
    { name: "invalid: encrypting to a key with no key given", input: "hi", error: "public key" },
    {
      name: "invalid: a damaged message",
      input: "-----BEGIN PGP MESSAGE-----\n\nAAAA\n-----END PGP MESSAGE-----",
      opts: { passphrase: "x" },
      error: "damaged",
    },
  ],
};
export default def;
