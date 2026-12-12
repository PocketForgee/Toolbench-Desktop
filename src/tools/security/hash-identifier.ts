import type { ToolDef } from "../../core/types";

// Most likely first: the hashes people actually meet at each length.
const BY_BYTES: Record<number, string[]> = {
  4: ["CRC-32", "Adler-32", "FNV-1a 32"],
  8: ["CRC-64", "xxHash64", "MySQL 3.x OLD_PASSWORD", "SipHash"],
  16: ["MD5", "NTLM", "MD4", "RIPEMD-128"],
  20: ["SHA-1", "RIPEMD-160", "Git object ID"],
  28: ["SHA-224", "SHA3-224"],
  32: ["SHA-256", "SHA3-256", "BLAKE2s", "BLAKE3", "Keccak-256 (Ethereum)"],
  48: ["SHA-384", "SHA3-384"],
  64: ["SHA-512", "SHA3-512", "BLAKE2b", "Whirlpool"],
};

const FORMATS: [RegExp, (m: RegExpExecArray) => string][] = [
  [
    /^\$2[abxy]?\$(\d\d)\$[./A-Za-z0-9]{53}$/,
    (m) => `bcrypt password hash, cost ${m[1]} (2^${Number(m[1])} rounds), salted`,
  ],
  [
    /^\$argon2(id|i|d)\$v=(\d+)\$m=(\d+),t=(\d+),p=(\d+)\$/,
    (m) => `Argon2${m[1]} password hash: ${Math.round(Number(m[3]) / 1024)} MiB memory, ${m[4]} passes, ${m[5]} lanes`,
  ],
  [/^\$(scrypt|7)\$/, () => "scrypt password hash"],
  [/^\$y\$/, () => "yescrypt password hash (current Linux /etc/shadow)"],
  [/^\$6\$(rounds=\d+\$)?[^$]{1,16}\$[./A-Za-z0-9]{86}$/, () => "SHA-512 crypt password hash (Linux /etc/shadow)"],
  [/^\$5\$(rounds=\d+\$)?[^$]{1,16}\$[./A-Za-z0-9]{43}$/, () => "SHA-256 crypt password hash (Linux /etc/shadow)"],
  [/^\$1\$[^$]{1,8}\$[./A-Za-z0-9]{22}$/, () => "MD5 crypt password hash (old Linux, Cisco); weak"],
  [/^\$apr1\$[^$]{1,8}\$[./A-Za-z0-9]{22}$/, () => "Apache MD5 (htpasswd); weak"],
  [/^\$[PH]\$[./A-Za-z0-9]{31}$/, () => "phpass password hash (WordPress, phpBB)"],
  [
    /^pbkdf2_(sha256|sha1)\$(\d+)\$/,
    (m) => `Django PBKDF2-${m[1]!.toUpperCase()} password hash, ${Number(m[2]).toLocaleString("en")} iterations`,
  ],
  [
    /^\$pbkdf2(-sha\d+)?\$(\d+)\$/,
    (m) => `PBKDF2${m[1]?.toUpperCase() ?? ""} password hash (passlib), ${m[2]} iterations`,
  ],
  [/^(bcrypt_sha256|argon2)\$/, (m) => `Django ${m[1]} password hash`],
  [/^\*[0-9A-F]{40}$/i, () => "MySQL 4.1+ password hash (SHA-1 of SHA-1)"],
  [/^\{(SSHA512|SSHA256|SSHA|SHA|MD5|SMD5|CRYPT)\}/i, (m) => `LDAP {${m[1]!.toUpperCase()}} password hash`],
  [
    /^(sha256|sha384|sha512)-[A-Za-z0-9+/]+={0,2}$/,
    (m) => `Subresource Integrity hash (${m[1]!.toUpperCase().replace("SHA", "SHA-")}, Base64)`,
  ],
  [/^[0-9a-f]{32}:.+$/i, () => "MD5 with a salt after the colon (Joomla, osCommerce and others)"],
];

export function identifyHash(raw: string): string {
  const h = raw.trim().replace(/^0x/i, "");
  for (const [re, say] of FORMATS) {
    const m = re.exec(h);
    if (m) return say(m);
  }
  const list = (bytes: number, enc: string) => {
    const names = BY_BYTES[bytes];
    if (!names) return undefined;
    const [first, ...rest] = names;
    return `${first}${rest.length ? ` (or ${rest.join(", ")})` : ""}, ${bytes * 8}-bit, ${enc}`;
  };
  if (/^[0-9a-f]+$/i.test(h) && h.length % 2 === 0) {
    const r = list(h.length / 2, "hex");
    if (r) return r;
  }
  if (/^[A-Za-z0-9+/]+={0,2}$/.test(h) && h.length % 4 === 0) {
    const r = list((h.length / 4) * 3 - (h.match(/=/g)?.length ?? 0), "Base64");
    if (r) return r;
  }
  if (/^[A-Za-z0-9_-]+$/.test(h)) {
    const r = list(Math.floor((h.length * 3) / 4), "Base64url");
    if (r && (h.length * 3) % 4 !== 1) return r;
  }
  return `Not a hash format I know (${[...h].length} characters)`;
}

const def: ToolDef<string, string> = {
  id: "hash-identifier",
  name: "Hash Identifier",
  category: "Security",
  template: "text",
  keywords: ["hash identifier", "what hash is this", "hash type", "md5 or sha1", "bcrypt", "password hash format"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Names the likely algorithm behind a hash: MD5, SHA-1, SHA-256, bcrypt with its cost, Argon2 with its memory, Linux shadow formats, Django, WordPress and more. Paste one per line.",
  async run(text) {
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 1) return identifyHash(lines[0]!);
    return lines
      .map((l) => `${[...l].length > 16 ? [...l].slice(0, 16).join("") + "…" : l}  ${identifyHash(l)}`)
      .join("\n");
  },
  examples: [
    {
      name: "an MD5",
      input: "5d41402abc4b2a76b9719d911017c592",
      expect: "MD5 (or NTLM, MD4, RIPEMD-128), 128-bit, hex",
    },
    {
      name: "edge: password hashes, one per line",
      input:
        "$2b$12$R9h/cIPz0gi.URNNX3kh2OPST9/PgBkqquzi.Ss7KIUgO2t0jWMUW\n$argon2id$v=19$m=65536,t=3,p=4$c29tZXNhbHQ$RdescudvJCsgt3ub+b+dWRWJTmaaJObG\npbkdf2_sha256$600000$abc$def",
      expect:
        "$2b$12$R9h/cIPz0…  bcrypt password hash, cost 12 (2^12 rounds), salted\n$argon2id$v=19$m…  Argon2id password hash: 64 MiB memory, 3 passes, 4 lanes\npbkdf2_sha256$60…  Django PBKDF2-SHA256 password hash, 600,000 iterations",
    },
    {
      name: "edge: a SHA-256 in Base64",
      input: "LCa0a2j/xo/5m0U8HTBBNBNCLXBkg7+g+YpeiGJm564=",
      expect: "SHA-256 (or SHA3-256, BLAKE2s, BLAKE3, Keccak-256 (Ethereum)), 256-bit, Base64",
    },
    { name: "invalid: not a hash", input: "hello world", expect: "Not a hash format I know (11 characters)" },
  ],
};
export default def;
