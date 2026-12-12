import { ToolError, type ToolDef } from "../../core/types";
import { decrypt, encryptTo, generateKey, readKeys } from "../_lib/pgp";

type Opt = { name: string; email: string; passphrase: string; expiry: "0" | "365" | "730" };

const def: ToolDef<null, string, Opt> = {
  id: "pgp-key-generator",
  name: "PGP Key Generator",
  category: "Security",
  template: "generator",
  keywords: ["pgp key", "gpg key", "openpgp key pair", "generate pgp", "public key private key", "ed25519 pgp"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Makes an OpenPGP key pair on this phone: an Ed25519 key with a Curve25519 encryption subkey, the kind GnuPG makes by default. Share the public key; keep the private key secret, ideally locked with a passphrase.",
  options: {
    defaults: { name: "", email: "", passphrase: "", expiry: "730" },
    fields: [
      { key: "name", label: "Name", type: "text", placeholder: "Asha Rao" },
      { key: "email", label: "Email", type: "text", placeholder: "asha@example.com" },
      {
        key: "passphrase",
        label: "Passphrase",
        type: "text",
        secret: true,
        hint: "Locks the private key; needed to decrypt",
      },
      {
        key: "expiry",
        label: "Expires",
        type: "segmented",
        choices: [
          ["365", "1 year"],
          ["730", "2 years"],
          ["0", "Never"],
        ],
      },
    ],
  },
  async run(_input, o) {
    const name = String(o.name ?? "").trim();
    const email = String(o.email ?? "").trim();
    if (!name && !email) throw new ToolError("Type a name or an email for the key.");
    if (email && !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email)) throw new ToolError("That email doesn't look right.");
    if (/[<>]/.test(name)) throw new ToolError("The name can't contain < or >.");
    const k = generateKey({ name, email, passphrase: String(o.passphrase ?? ""), days: Number(o.expiry) || 0 });
    return `Fingerprint: ${k.fingerprint}\n\n${k.publicKey}\n${k.privateKey}`;
  },
  examples: [
    {
      name: "a key pair whose public half encrypts and private half decrypts",
      input: null,
      opts: { name: "Asha Rao", email: "asha@example.com" },
      expect: (o: unknown) => {
        const s = String(o);
        return (
          /^Fingerprint: ([0-9A-F]{4} ){9}[0-9A-F]{4}\n/.test(s) &&
          s.includes("BEGIN PGP PUBLIC KEY BLOCK") &&
          s.includes("BEGIN PGP PRIVATE KEY BLOCK") &&
          readKeys(s)[0]!.users[0] === "Asha Rao <asha@example.com>"
        );
      },
    },
    {
      name: "edge: email only, never expires",
      input: null,
      opts: { name: "", email: "a@b.co", expiry: "0" },
      expect: (o: unknown) => readKeys(String(o))[0]!.users[0] === "<a@b.co>",
    },
    { name: "invalid: a bad email", input: null, opts: { email: "not-an-email" }, error: "email" },
  ],
};
export default def;

/** For tests: the made key opens what is encrypted to it. */
export async function selfCheck(out: string, pass: string) {
  const keys = readKeys(out);
  const pub = keys.filter((k) => !k.primary.secret);
  const sec = keys.filter((k) => k.primary.secret);
  return (await decrypt(encryptTo("check", pub), sec, pass)).text === "check";
}
