import { ToolError, type ToolDef } from "../../core/types";
import { base64Decode, base64Encode, utf8 } from "../_lib/codec";
import { randomBytes } from "../_lib/random";

type Opt = { mode: "hash" | "verify"; algo: "bcrypt" | "argon2id"; cost: string; argon: string; hash: string };

const ARGON: Record<string, { m: number; t: number; p: number }> = {
  // OWASP Password Storage Cheat Sheet: m=19 MiB, t=2, p=1 is the minimum for Argon2id.
  owasp: { m: 19456, t: 2, p: 1 },
  strong: { m: 65536, t: 3, p: 1 },
  light: { m: 8192, t: 2, p: 1 },
};
const b64 = (b: Uint8Array) => base64Encode(b).replace(/=+$/, "");

/** Argon2id in the PHC string format every library reads: $argon2id$v=19$m=…,t=…,p=…$salt$hash */
export async function argonHash(pw: string, p: { m: number; t: number; p: number }, salt = randomBytes(16)) {
  const { argon2idAsync } = await import("@noble/hashes/argon2.js");
  const h = await argon2idAsync(utf8(pw), salt, { ...p, dkLen: 32 });
  return `$argon2id$v=19$m=${p.m},t=${p.t},p=${p.p}$${b64(salt)}$${b64(h)}`;
}

async function argonVerify(pw: string, phc: string) {
  const m = /^\$argon2id\$v=19\$m=(\d+),t=(\d+),p=(\d+)\$([A-Za-z0-9+/]+)\$([A-Za-z0-9+/]+)$/.exec(phc);
  if (!m) throw new ToolError("That isn't an Argon2id hash. It should start with $argon2id$v=19$m=");
  const [mem, t, p] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (mem > 262144 || t > 10 || p > 8 || mem < 8 * p)
    throw new ToolError("This hash asks for more than 256 MiB or 10 passes; it won't be checked on a phone.");
  const want = base64Decode(m[5]!);
  const { argon2idAsync } = await import("@noble/hashes/argon2.js");
  const got = await argon2idAsync(utf8(pw), base64Decode(m[4]!), { m: mem, t, p, dkLen: want.length });
  // Compare every byte so the time doesn't depend on where they differ.
  let diff = got.length ^ want.length;
  for (let i = 0; i < want.length; i++) diff |= got[i]! ^ want[i]!;
  return diff === 0;
}

const def: ToolDef<string, string, Opt> = {
  id: "bcrypt-and-argon2-hash-tool",
  name: "bcrypt & Argon2 Hash Tool",
  category: "Security",
  template: "text",
  keywords: ["bcrypt generator", "argon2 hash", "password hash", "verify bcrypt", "argon2id", "hash password"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Hashes a password with bcrypt or Argon2id (OWASP settings by default) for storing in a database, or checks a password against an existing hash. Each hash gets a fresh random salt.",
  options: {
    defaults: { mode: "hash", algo: "bcrypt", cost: "10", argon: "owasp", hash: "" },
    fields: [
      {
        key: "mode",
        label: "Do",
        type: "segmented",
        choices: [
          ["hash", "Make a hash"],
          ["verify", "Check a password"],
        ],
      },
      {
        key: "algo",
        label: "Algorithm",
        type: "segmented",
        choices: [
          ["bcrypt", "bcrypt"],
          ["argon2id", "Argon2id"],
        ],
        when: (o) => o.mode !== "verify",
      },
      {
        key: "cost",
        label: "bcrypt cost",
        type: "chips",
        choices: [
          ["8", "8"],
          ["10", "10"],
          ["12", "12"],
          ["14", "14"],
        ],
        when: (o) => o.mode !== "verify" && o.algo !== "argon2id",
      },
      {
        key: "argon",
        label: "Argon2id settings",
        type: "chips",
        choices: [
          ["light", "8 MiB, 2 passes"],
          ["owasp", "19 MiB, 2 passes (OWASP)"],
          ["strong", "64 MiB, 3 passes"],
        ],
        when: (o) => o.mode !== "verify" && o.algo === "argon2id",
      },
      { key: "hash", label: "Hash to check against", type: "text", when: (o) => o.mode === "verify" },
    ],
  },
  async run(pw, o) {
    if (!pw) return "";
    if ([...pw].length > 1024) throw new ToolError("Use up to 1,024 characters.");
    if (o.mode === "verify") {
      const h = typeof o.hash === "string" ? o.hash.trim() : "";
      if (!h) throw new ToolError("Paste the hash to check the password against.");
      let ok: boolean;
      if (/^\$2[abxy]\$\d\d\$/.test(h)) {
        if (h.length !== 60) throw new ToolError("A bcrypt hash is 60 characters long.");
        const bcrypt = (await import("bcryptjs")).default;
        ok = await bcrypt.compare(pw, h);
      } else if (h.startsWith("$argon2id$")) ok = await argonVerify(pw, h);
      else throw new ToolError("Paste a bcrypt hash ($2b$…) or an Argon2id hash ($argon2id$…).");
      return ok ? "Match: this password produces the hash." : "No match: this isn't the password for that hash.";
    }
    if (o.algo === "argon2id")
      return argonHash(pw, ARGON[Object.hasOwn(ARGON, String(o.argon)) ? String(o.argon) : "owasp"]!);
    // bcrypt reads only the first 72 bytes of a password.
    if (utf8(pw).length > 72)
      throw new ToolError("bcrypt only uses the first 72 bytes of a password. Use Argon2id for longer ones.");
    const bcrypt = (await import("bcryptjs")).default;
    const cost = ["8", "10", "12", "14"].includes(String(o.cost)) ? Number(o.cost) : 10;
    return bcrypt.hash(pw, cost);
  },
  examples: [
    {
      name: "bcrypt at cost 8",
      input: "hunter2",
      opts: { cost: "8" },
      expect: (s) => /^\$2b\$08\$[./A-Za-z0-9]{53}$/.test(s),
    },
    {
      // Test vector from the OpenBSD / John the Ripper bcrypt suite.
      name: "edge: verify a known bcrypt hash",
      input: "U*U",
      opts: { mode: "verify", hash: "$2a$05$CCCCCCCCCCCCCCCCCCCCC.E5YPO9kmyuRGyh0XouQYb4YMJKvyOeW" },
      expect: "Match: this password produces the hash.",
    },
    {
      name: "edge: Argon2id in PHC format",
      input: "hunter2",
      opts: { algo: "argon2id", argon: "light" },
      expect: (s) => /^\$argon2id\$v=19\$m=8192,t=2,p=1\$[A-Za-z0-9+/]{22}\$[A-Za-z0-9+/]{43}$/.test(s),
    },
    {
      name: "invalid: unknown hash",
      input: "x",
      opts: { mode: "verify", hash: "5f4dcc3b5aa765d61d8327deb882cf99" },
      error: "bcrypt hash",
    },
  ],
};
export default def;
