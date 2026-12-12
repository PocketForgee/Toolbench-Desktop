import { ToolError, type ToolDef } from "../../core/types";
import {
  bits,
  ctx,
  NULL,
  octet,
  oid,
  oidText,
  printable,
  readDer,
  seq,
  set,
  small,
  strText,
  time,
  timeText,
  uint,
  utf8Str,
  type Asn,
} from "../_lib/asn1";
import { base64Decode, hexEncode } from "../_lib/codec";
import { pem } from "../_lib/keys";
import { int, randomBytes } from "../_lib/random";

type Opt = {
  mode: "decode" | "csr" | "self";
  key: "ec" | "rsa2048" | "rsa4096";
  org: string;
  country: string;
  days: number;
};

const OIDS: Record<string, string> = {
  "1.2.840.113549.1.1.1": "RSA",
  "1.2.840.10045.2.1": "EC",
  "1.3.101.112": "Ed25519",
  "1.3.101.113": "Ed448",
  "1.3.101.110": "X25519",
  "1.2.840.10045.3.1.7": "P-256",
  "1.3.132.0.34": "P-384",
  "1.3.132.0.35": "P-521",
  "1.2.840.113549.1.1.5": "SHA-1 with RSA",
  "1.2.840.113549.1.1.11": "SHA-256 with RSA",
  "1.2.840.113549.1.1.12": "SHA-384 with RSA",
  "1.2.840.113549.1.1.13": "SHA-512 with RSA",
  "1.2.840.113549.1.1.10": "RSA-PSS",
  "1.2.840.10045.4.3.2": "ECDSA with SHA-256",
  "1.2.840.10045.4.3.3": "ECDSA with SHA-384",
  "1.2.840.10045.4.3.4": "ECDSA with SHA-512",
};
const NAMES: Record<string, string> = {
  "2.5.4.3": "CN",
  "2.5.4.6": "C",
  "2.5.4.7": "L",
  "2.5.4.8": "ST",
  "2.5.4.10": "O",
  "2.5.4.11": "OU",
  "2.5.4.5": "serialNumber",
  "1.2.840.113549.1.9.1": "E",
  "0.9.2342.19200300.100.1.25": "DC",
  "2.5.4.97": "organizationIdentifier",
};
const EKU: Record<string, string> = {
  "1.3.6.1.5.5.7.3.1": "TLS server",
  "1.3.6.1.5.5.7.3.2": "TLS client",
  "1.3.6.1.5.5.7.3.3": "code signing",
  "1.3.6.1.5.5.7.3.4": "email",
  "1.3.6.1.5.5.7.3.8": "time stamping",
  "1.3.6.1.5.5.7.3.9": "OCSP signing",
};
const KU = [
  "digital signature",
  "non-repudiation",
  "key encipherment",
  "data encipherment",
  "key agreement",
  "certificate signing",
  "CRL signing",
  "encipher only",
  "decipher only",
];

const nameText = (n: Asn) =>
  n.kids
    .flatMap((rdn) =>
      rdn.kids.map((a) => `${NAMES[oidText(a.kids[0]!.v)] ?? oidText(a.kids[0]!.v)}=${strText(a.kids[1]!)}`),
    )
    .join(", ") || "(empty)";

function keyText(spki: Asn): string {
  const alg = spki.kids[0]!;
  const name = OIDS[oidText(alg.kids[0]!.v)] ?? oidText(alg.kids[0]!.v);
  if (name === "EC") return `EC ${OIDS[oidText(alg.kids[1]?.v ?? new Uint8Array())] ?? "curve"}`;
  if (name === "RSA") {
    const rsa = readDer(spki.kids[1]!.v.subarray(1));
    const mod = rsa.kids[0]!.v;
    let k = 0;
    while (mod[k] === 0) k++;
    return `RSA ${(mod.length - k) * 8 - Math.clz32(mod[k]!) + 24} bits`;
  }
  return name;
}

function sanText(v: Uint8Array): string {
  return readDer(v)
    .kids.map((g) => {
      if (g.tag === 2) return `DNS:${strText(g)}`;
      if (g.tag === 1) return `email:${strText(g)}`;
      if (g.tag === 6) return `URI:${strText(g)}`;
      if (g.tag === 7)
        return `IP:${g.v.length === 4 ? [...g.v].join(".") : (hexEncode(g.v).match(/.{4}/g) ?? []).join(":")}`;
      return `other(${g.tag})`;
    })
    .join(", ");
}

function extensions(exts: Asn[]): string[] {
  const out: string[] = [];
  for (const e of exts) {
    const id = oidText(e.kids[0]!.v);
    const val = e.kids.at(-1)!.v;
    const crit = e.kids.length === 3 && e.kids[1]!.v[0] === 0xff ? " (critical)" : "";
    if (id === "2.5.29.17") out.push(`Names (SAN): ${sanText(val)}`);
    else if (id === "2.5.29.15") {
      const b = readDer(val).v;
      const used = KU.filter((_, i) => i < (b.length - 1) * 8 && b[1 + (i >> 3)]! & (0x80 >> (i & 7)));
      out.push(`Key usage${crit}: ${used.join(", ")}`);
    } else if (id === "2.5.29.37")
      out.push(
        `Extended key usage: ${readDer(val)
          .kids.map((k) => EKU[oidText(k.v)] ?? oidText(k.v))
          .join(", ")}`,
      );
    else if (id === "2.5.29.19") {
      const s = readDer(val);
      const ca = s.kids[0]?.tag === 1 && s.kids[0].v[0] === 0xff;
      const len = s.kids.find((k) => k.tag === 2);
      out.push(`Basic constraints${crit}: ${ca ? `CA${len ? `, path length ${len.v[0]}` : ""}` : "not a CA"}`);
    } else if (id === "2.5.29.14") out.push(`Subject key id: ${hexEncode(readDer(val).v, ":")}`);
    else if (id === "2.5.29.35") {
      const k = readDer(val).kids.find((x) => x.tag === 0 && x.cls === 2);
      if (k) out.push(`Authority key id: ${hexEncode(k.v, ":")}`);
    } else if (id === "1.3.6.1.4.1.11129.2.4.2") out.push("Certificate Transparency: signed timestamps present");
  }
  return out;
}

const days = (ms: number) => Math.round(ms / 86_400_000);
const date = (d: Date) =>
  d
    .toISOString()
    .replace("T", " ")
    .replace(/:\d\d\.\d+Z$/, " UTC");

async function fingerprints(raw: Uint8Array) {
  const { sha256 } = await import("@noble/hashes/sha2.js");
  const { sha1 } = await import("@noble/hashes/legacy.js");
  return [
    `SHA-256 fingerprint: ${hexEncode(sha256(raw), ":", true)}`,
    `SHA-1 fingerprint: ${hexEncode(sha1(raw), ":", true)}`,
  ];
}

export async function decodeCert(der: Uint8Array, now = Date.now()): Promise<string[]> {
  const c = readDer(der);
  const tbs = c.kids[0]!;
  const k = tbs.kids;
  const off = k[0]!.cls === 2 && k[0]!.tag === 0 ? 1 : 0;
  const version = off ? k[0]!.kids[0]!.v[0]! + 1 : 1;
  const [serial, sig, issuer, validity, subject, spki] = k.slice(off, off + 6) as Asn[];
  const from = timeText(validity!.kids[0]!),
    to = timeText(validity!.kids[1]!);
  const left = to.getTime() - now;
  const exts = k.find((x) => x.cls === 2 && x.tag === 3)?.kids[0]?.kids ?? [];
  return [
    `Certificate (version ${version})`,
    `Subject: ${nameText(subject!)}`,
    `Issuer: ${nameText(issuer!)}${nameText(issuer!) === nameText(subject!) ? " (self-signed)" : ""}`,
    `Valid: ${date(from)} to ${date(to)} (${now < from.getTime() ? "not valid yet" : left < 0 ? `expired ${-days(left)} days ago` : `${days(left)} days left`})`,
    `Key: ${keyText(spki!)}`,
    `Signature: ${OIDS[oidText(sig!.kids[0]!.v)] ?? oidText(sig!.kids[0]!.v)}`,
    `Serial: ${hexEncode(serial!.v, ":")}`,
    ...extensions(exts),
    ...(await fingerprints(der)),
  ];
}

function decodeCsr(d: Uint8Array): string[] {
  const c = readDer(d);
  const info = c.kids[0]!;
  const [, subject, spki, attrs] = info.kids;
  const out = [
    "Certificate signing request",
    `Subject: ${nameText(subject!)}`,
    `Key: ${keyText(spki!)}`,
    `Signature: ${OIDS[oidText(c.kids[1]!.kids[0]!.v)] ?? "?"}`,
  ];
  for (const a of attrs?.kids ?? [])
    if (oidText(a.kids[0]!.v) === "1.2.840.113549.1.9.14") out.push(...extensions(a.kids[1]!.kids[0]!.kids));
  return out;
}

function decodeKey(label: string, d: Uint8Array): string[] {
  const c = readDer(d);
  if (label === "PUBLIC KEY") return ["Public key", `Key: ${keyText(c)}`];
  if (label === "ENCRYPTED PRIVATE KEY") return ["Encrypted private key (PKCS#8). The password is needed to read it."];
  if (label === "RSA PRIVATE KEY")
    return [
      "Private key (PKCS#1, RSA)",
      `Key: RSA ${(c.kids[1]!.v.length - (c.kids[1]!.v[0] === 0 ? 1 : 0)) * 8} bits`,
      "Keep this file secret.",
    ];
  if (label === "EC PRIVATE KEY") return ["Private key (SEC1, EC)", "Keep this file secret."];
  const alg = c.kids[1]!;
  const name = OIDS[oidText(alg.kids[0]!.v)] ?? oidText(alg.kids[0]!.v);
  return [
    `Private key (PKCS#8, ${name}${name === "EC" ? ` ${OIDS[oidText(alg.kids[1]!.v)] ?? ""}` : ""})`,
    "Keep this file secret.",
  ];
}

// ---------- making keys, CSRs and certificates ----------
const nameDer = (cn: string, o: string, country: string) =>
  seq(
    ...(country ? [set(seq(oid("2.5.4.6"), printable(country)))] : []),
    ...(o ? [set(seq(oid("2.5.4.10"), utf8Str(o)))] : []),
    set(seq(oid("2.5.4.3"), utf8Str(cn))),
  );

function sanDer(names: string[]) {
  return seq(
    ...names.map((n) =>
      /^\d{1,3}(\.\d{1,3}){3}$/.test(n)
        ? ctx(7, new Uint8Array(n.split(".").map(Number)), false)
        : ctx(2, new TextEncoder().encode(n), false),
    ),
  );
}
const ext = (id: string, value: Uint8Array, critical = false) =>
  seq(oid(id), ...(critical ? [new Uint8Array([1, 1, 0xff])] : []), octet(value));

/** WebCrypto's raw r‖s ECDSA signature as the DER SEQUENCE certificates use. */
function ecdsaDer(sig: Uint8Array) {
  const h = sig.length / 2;
  return seq(uint(sig.subarray(0, h)), uint(sig.subarray(h)));
}

export async function makeKeyAndSign(kind: Opt["key"]) {
  const ec = kind === "ec";
  const alg = ec
    ? { name: "ECDSA", namedCurve: "P-256" }
    : {
        name: "RSASSA-PKCS1-v1_5",
        modulusLength: kind === "rsa4096" ? 4096 : 2048,
        publicExponent: new Uint8Array([1, 0, 1]),
        hash: "SHA-256",
      };
  const kp = (await crypto.subtle.generateKey(alg, true, ["sign", "verify"])) as CryptoKeyPair;
  const spki = new Uint8Array(await crypto.subtle.exportKey("spki", kp.publicKey));
  const pkcs8 = new Uint8Array(await crypto.subtle.exportKey("pkcs8", kp.privateKey));
  const sigAlg = ec ? seq(oid("1.2.840.10045.4.3.2")) : seq(oid("1.2.840.113549.1.1.11"), NULL);
  const sign = async (tbs: Uint8Array) => {
    const s = new Uint8Array(
      await crypto.subtle.sign(
        ec ? { name: "ECDSA", hash: "SHA-256" } : { name: "RSASSA-PKCS1-v1_5" },
        kp.privateKey,
        new Uint8Array(tbs),
      ),
    );
    return bits(ec ? ecdsaDer(s) : s);
  };
  return { spki, pkcs8, sigAlg, sign, ec };
}

export async function makeCsr(names: string[], o: Pick<Opt, "key" | "org" | "country">) {
  const k = await makeKeyAndSign(o.key);
  const info = seq(
    small(0),
    nameDer(names[0]!, o.org, o.country),
    k.spki,
    ctx(0, seq(oid("1.2.840.113549.1.9.14"), set(seq(ext("2.5.29.17", sanDer(names)))))),
  );
  return { key: k.pkcs8, der: seq(info, k.sigAlg, await k.sign(info)) };
}

export async function makeSelfSigned(
  names: string[],
  o: Pick<Opt, "key" | "org" | "country" | "days">,
  now = new Date(),
) {
  const k = await makeKeyAndSign(o.key);
  const serial = randomBytes(16);
  serial[0]! &= 0x7f;
  const { sha1 } = await import("@noble/hashes/legacy.js");
  const pub = readDer(k.spki).kids[1]!.v.subarray(1);
  const name = nameDer(names[0]!, o.org, o.country);
  const tbs = seq(
    ctx(0, small(2)),
    uint(serial),
    k.sigAlg,
    name,
    seq(time(now), time(new Date(now.getTime() + o.days * 86_400_000))),
    name,
    k.spki,
    ctx(
      3,
      seq(
        ext("2.5.29.19", seq(), true),
        ext("2.5.29.15", k.ec ? bits(new Uint8Array([0x80]), 7) : bits(new Uint8Array([0xa0]), 5), true),
        ext("2.5.29.37", seq(oid("1.3.6.1.5.5.7.3.1"))),
        ext("2.5.29.17", sanDer(names)),
        ext("2.5.29.14", octet(sha1(pub))),
      ),
    ),
  );
  return { key: k.pkcs8, der: seq(tbs, k.sigAlg, await k.sign(tbs)) };
}

const HOST = /^(\*\.)?([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)*[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/i;

const def: ToolDef<string, string, Opt> = {
  id: "certificate-pem-and-csr-tool",
  name: "Certificate (PEM) & CSR Tool",
  category: "Security",
  template: "text",
  keywords: [
    "ssl certificate decoder",
    "csr generator",
    "pem decoder",
    "x509 viewer",
    "self-signed certificate",
    "check certificate expiry",
  ],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Reads PEM certificates, chains, CSRs and keys: who it's for, who issued it, expiry, domain names, key type and fingerprints. Or type domain names to make a new private key with a CSR or a self-signed certificate, made on this device.",
  options: {
    defaults: { mode: "decode", key: "ec", org: "", country: "", days: 365 },
    fields: [
      {
        key: "mode",
        label: "Do",
        type: "segmented",
        choices: [
          ["decode", "Read PEM"],
          ["csr", "Make a CSR"],
          ["self", "Self-signed"],
        ],
      },
      {
        key: "key",
        label: "Key",
        type: "segmented",
        choices: [
          ["ec", "EC P-256"],
          ["rsa2048", "RSA 2048"],
          ["rsa4096", "RSA 4096"],
        ],
        when: (o) => o.mode !== "decode",
      },
      { key: "org", label: "Organisation (optional)", type: "text", when: (o) => o.mode !== "decode" },
      {
        key: "country",
        label: "Country code (optional)",
        type: "text",
        placeholder: "IN",
        when: (o) => o.mode !== "decode",
      },
      {
        key: "days",
        label: "Valid for",
        type: "number",
        min: 1,
        max: 3650,
        unit: "days",
        when: (o) => o.mode === "self",
      },
    ],
  },
  async run(text, o) {
    if (!text.trim()) return "";
    if (o.mode === "csr" || o.mode === "self") {
      const names = [
        ...new Set(
          text
            .split(/[\s,]+/)
            .map((n) => n.trim().toLowerCase())
            .filter(Boolean),
        ),
      ];
      const bad = names.find((n) => !HOST.test(n) && !/^\d{1,3}(\.\d{1,3}){3}$/.test(n));
      if (bad) throw new ToolError(`${bad} isn't a domain name or IPv4 address.`);
      if (names.length > 100) throw new ToolError("Use up to 100 names.");
      const country = typeof o.country === "string" ? o.country.trim().toUpperCase() : "";
      if (country && !/^[A-Z]{2}$/.test(country))
        throw new ToolError("The country code is two letters, like IN or US.");
      const opts = {
        key: (["ec", "rsa2048", "rsa4096"] as const).includes(o.key) ? o.key : "ec",
        org: typeof o.org === "string" ? o.org.trim() : "",
        country,
        days: int(o.days, 1, 3650, 365),
      } as const;
      const made = o.mode === "csr" ? await makeCsr(names, opts) : await makeSelfSigned(names, opts);
      return [
        "# Private key. Keep it secret: anyone with it can pose as your site.",
        pem("PRIVATE KEY", made.key),
        "",
        o.mode === "csr"
          ? `# Certificate signing request for ${names.join(", ")}. Send this to your certificate authority.`
          : `# Self-signed certificate for ${names.join(", ")}. Browsers will warn; use it for testing.`,
        pem(o.mode === "csr" ? "CERTIFICATE REQUEST" : "CERTIFICATE", made.der),
      ].join("\n");
    }
    const blocks = [...text.matchAll(/-----BEGIN ([A-Z0-9 ]+)-----([\s\S]*?)-----END \1-----/g)];
    if (!blocks.length) throw new ToolError("Paste a PEM block, starting with -----BEGIN CERTIFICATE----- or similar.");
    const out: string[] = [];
    for (const [k, b] of blocks.entries()) {
      const label = b[1]!;
      let bytes: Uint8Array;
      try {
        bytes = base64Decode(b[2]!.replace(/^[\w-]+:.*$/gm, "").replace(/\s+/g, ""));
      } catch {
        throw new ToolError(`Block ${k + 1} (${label}) isn't valid base64.`);
      }
      let lines: string[];
      try {
        if (label === "CERTIFICATE" || label === "TRUSTED CERTIFICATE") lines = await decodeCert(bytes);
        else if (label === "CERTIFICATE REQUEST" || label === "NEW CERTIFICATE REQUEST") lines = decodeCsr(bytes);
        else if (/KEY$/.test(label)) lines = decodeKey(label, bytes);
        else lines = [`${label}: not something this tool reads.`];
      } catch (e) {
        if (e instanceof ToolError) throw new ToolError(`Block ${k + 1} (${label}): ${e.message}`);
        throw new ToolError(`Block ${k + 1} (${label}) isn't a well-formed ${label.toLowerCase()}.`);
      }
      out.push(blocks.length > 1 ? `[${k + 1}] ${lines.join("\n")}` : lines.join("\n"));
    }
    return out.join("\n\n");
  },
  examples: [
    {
      name: "make and read back a self-signed certificate",
      input: "example.com, www.example.com",
      opts: { mode: "self", org: "Example", country: "IN" },
      expect: (s) =>
        s.startsWith("# Private key.") &&
        s.includes("-----BEGIN PRIVATE KEY-----") &&
        s.includes("-----BEGIN CERTIFICATE-----"),
    },
    {
      name: "edge: a CSR with an IP address",
      input: "intranet.local 10.0.0.5",
      opts: { mode: "csr" },
      expect: (s) => s.includes("-----BEGIN CERTIFICATE REQUEST-----") && s.includes("for intranet.local, 10.0.0.5"),
    },
    {
      name: "edge: reads a public key",
      input:
        "-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEAGb9ECWmEzf6FQbrBZ9w7lshQhqowtrbLDFw4rXAxZuE=\n-----END PUBLIC KEY-----",
      expect: "Public key\nKey: Ed25519",
    },
    { name: "invalid: bad domain", input: "exa mple!.com", opts: { mode: "csr" }, error: "isn't a domain name" },
    { name: "invalid: no PEM", input: "hello", error: "Paste a PEM block" },
  ],
};
export default def;
