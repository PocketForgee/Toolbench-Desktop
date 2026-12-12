// A small OpenPGP (RFC 4880 / 9580, version 4 keys) for the two PGP tools.
// Makes Ed25519 + Curve25519 keys (GnuPG's default kind), encrypts to Curve25519 and RSA keys or with a
// password, and decrypts those. Messages use AES with an integrity check (SEIPD v1 + MDC).
// shortcut: no signing or signature checks, no AEAD (v2) packets, no NIST/Brainpool curves; add when asked.
import { aeskw, cfb, ecb } from "@noble/ciphers/aes.js";
import { ed25519, x25519 } from "@noble/curves/ed25519.js";
import { sha1 } from "@noble/hashes/legacy.js";
import { sha224, sha256, sha384, sha512 } from "@noble/hashes/sha2.js";
import { ToolError } from "../../core/types";

const enc = new TextEncoder();
const rand = (n: number) => crypto.getRandomValues(new Uint8Array(n));
const cat = (...parts: (Uint8Array | number[])[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
};
const u16 = (n: number) => [(n >> 8) & 255, n & 255];
const u32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const hex = (b: Uint8Array) =>
  Array.from(b, (x) => x.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
const eq = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((x, i) => x === b[i]);
const sum16 = (b: Uint8Array) => b.reduce((s, x) => (s + x) & 0xffff, 0);
const padLeft = (b: Uint8Array, n: number) =>
  b.length >= n ? b.slice(b.length - n) : cat(new Uint8Array(n - b.length), b);
const bad = (what: string) => new ToolError(`This PGP data is damaged (${what}).`);

// ---------- armor ----------
function crc24(b: Uint8Array) {
  let crc = 0xb704ce;
  for (const x of b) {
    crc ^= x << 16;
    for (let i = 0; i < 8; i++) {
      crc <<= 1;
      if (crc & 0x1000000) crc ^= 0x1864cfb;
    }
  }
  return crc & 0xffffff;
}
const b64 = (b: Uint8Array) => btoa(Array.from(b, (x) => String.fromCharCode(x)).join(""));

export function armor(type: "MESSAGE" | "PUBLIC KEY BLOCK" | "PRIVATE KEY BLOCK", b: Uint8Array) {
  const body = b64(b).replace(/.{64}/g, "$&\n").replace(/\n$/, "");
  const c = crc24(b);
  return `-----BEGIN PGP ${type}-----\n\n${body}\n=${b64(new Uint8Array([c >> 16, (c >> 8) & 255, c & 255]))}\n-----END PGP ${type}-----\n`;
}

/** Every armored block in the text, in order. */
export function dearmor(text: string): { type: string; data: Uint8Array }[] {
  const out: { type: string; data: Uint8Array }[] = [];
  for (const m of text.matchAll(/-----BEGIN PGP ([A-Z ,/0-9]+)-----([\s\S]*?)-----END PGP \1-----/g)) {
    const lines = m[2]!.split(/\r?\n/).map((l) => l.trim());
    let i = 0;
    while (i < lines.length && (lines[i] === "" || /^[A-Za-z-]+: /.test(lines[i]!))) i++;
    const body = lines.slice(i).filter((l) => l && !/^=[A-Za-z0-9+/]{4}$/.test(l));
    const sum = lines.find((l) => /^=[A-Za-z0-9+/]{4}$/.test(l));
    let data: Uint8Array;
    try {
      data = Uint8Array.from(atob(body.join("")), (c) => c.charCodeAt(0));
    } catch {
      throw bad("the armor isn't base64");
    }
    if (sum) {
      const c = Uint8Array.from(atob(sum.slice(1)), (x) => x.charCodeAt(0));
      if (((c[0]! << 16) | (c[1]! << 8) | c[2]!) !== crc24(data))
        throw bad("the armor checksum doesn't match; was it cut short?");
    }
    out.push({ type: m[1]!, data });
  }
  return out;
}

// ---------- packets ----------
type Packet = { tag: number; body: Uint8Array };

function packet(tag: number, body: Uint8Array) {
  const n = body.length;
  const len = n < 192 ? [n] : n < 8384 ? [((n - 192) >> 8) + 192, (n - 192) & 255] : [255, ...u32(n)];
  return cat([0xc0 | tag], len, body);
}

export function readPackets(b: Uint8Array): Packet[] {
  const out: Packet[] = [];
  let p = 0;
  const need = (n: number) => {
    if (p + n > b.length) throw bad("a packet runs past the end");
  };
  while (p < b.length) {
    const h = b[p++]!;
    if (!(h & 0x80)) throw bad("not a packet");
    let tag: number;
    let body: Uint8Array;
    if (h & 0x40) {
      tag = h & 0x3f;
      const parts: Uint8Array[] = [];
      for (;;) {
        need(1);
        const l1 = b[p++]!;
        let len: number;
        let partial = false;
        if (l1 < 192) len = l1;
        else if (l1 < 224) {
          need(1);
          len = ((l1 - 192) << 8) + b[p++]! + 192;
        } else if (l1 === 255) {
          need(4);
          len = ((b[p]! << 24) | (b[p + 1]! << 16) | (b[p + 2]! << 8) | b[p + 3]!) >>> 0;
          p += 4;
        } else {
          len = 1 << (l1 & 0x1f);
          partial = true;
        }
        need(len);
        parts.push(b.subarray(p, p + len));
        p += len;
        if (!partial) break;
      }
      body = parts.length === 1 ? parts[0]! : cat(...parts);
    } else {
      tag = (h >> 2) & 0xf;
      const lt = h & 3;
      let len: number;
      if (lt === 3) len = b.length - p;
      else {
        const n = [1, 2, 4][lt]!;
        need(n);
        len = 0;
        for (let i = 0; i < n; i++) len = len * 256 + b[p++]!;
      }
      need(len);
      body = b.subarray(p, p + len);
      p += len;
    }
    out.push({ tag, body });
  }
  return out;
}

class Reader {
  p = 0;
  constructor(readonly b: Uint8Array) {}
  byte() {
    if (this.p >= this.b.length) throw bad("cut short");
    return this.b[this.p++]!;
  }
  take(n: number) {
    if (this.p + n > this.b.length) throw bad("cut short");
    return this.b.subarray(this.p, (this.p += n));
  }
  u16() {
    return (this.byte() << 8) | this.byte();
  }
  u32() {
    return ((this.u16() << 16) | this.u16()) >>> 0;
  }
  mpi() {
    return this.take((this.u16() + 7) >> 3);
  }
  rest() {
    return this.take(this.b.length - this.p);
  }
}

function mpi(b: Uint8Array) {
  let i = 0;
  while (i < b.length - 1 && b[i] === 0) i++;
  const v = b.subarray(i);
  const bits = v.length ? (v.length - 1) * 8 + (32 - Math.clz32(v[0]!)) : 0;
  return cat(u16(bits), v);
}
const big = (b: Uint8Array) => (b.length ? BigInt("0x" + hex(b)) : 0n);
function bytesOf(n: bigint, len: number) {
  const h = n.toString(16);
  return padLeft(
    Uint8Array.from((h.length % 2 ? "0" + h : h).match(/../g) ?? [], (x) => parseInt(x, 16)),
    len,
  );
}
function modPow(b: bigint, e: bigint, m: bigint) {
  let r = 1n;
  b %= m;
  while (e > 0n) {
    if (e & 1n) r = (r * b) % m;
    b = (b * b) % m;
    e >>= 1n;
  }
  return r;
}

// ---------- algorithms ----------
const HASH: Record<
  number,
  { f: (b: Uint8Array) => Uint8Array; create: () => { update(b: Uint8Array): unknown; digest(): Uint8Array } }
> = {
  2: { f: sha1, create: () => sha1.create() },
  8: { f: sha256, create: () => sha256.create() },
  9: { f: sha384, create: () => sha384.create() },
  10: { f: sha512, create: () => sha512.create() },
  11: { f: sha224, create: () => sha224.create() },
};
const SYM_NAME: Record<number, string> = {
  1: "IDEA",
  2: "TripleDES",
  3: "CAST5",
  4: "Blowfish",
  10: "Twofish",
  11: "Camellia",
  12: "Camellia",
  13: "Camellia",
};
function aesKeyLen(algo: number) {
  const n = { 7: 16, 8: 24, 9: 32 }[algo];
  if (!n) throw new ToolError(`${SYM_NAME[algo] ?? `Cipher ${algo}`} isn't supported; only AES is.`);
  return n;
}
const hashOf = (algo: number) => {
  const h = HASH[algo];
  if (!h) throw new ToolError(`Hash ${algo} isn't supported.`);
  return h;
};

const OID_ED25519 = Uint8Array.from([0x2b, 0x06, 0x01, 0x04, 0x01, 0xda, 0x47, 0x0f, 0x01]);
const OID_CV25519 = Uint8Array.from([0x2b, 0x06, 0x01, 0x04, 0x01, 0x97, 0x55, 0x01, 0x05, 0x01]);

/** String-to-key: a passphrase into a cipher key (simple, salted or iterated and salted). */
function s2kRead(r: Reader) {
  const type = r.byte();
  if (type === 4) throw new ToolError("Argon2-protected keys aren't supported yet.");
  if (![0, 1, 3].includes(type)) throw bad(`unknown passphrase scheme ${type}`);
  const hash = r.byte();
  const salt = type ? r.take(8).slice() : new Uint8Array();
  const c = type === 3 ? r.byte() : 0;
  return { type, hash, salt, count: type === 3 ? (16 + (c & 15)) << ((c >> 4) + 6) : 0, raw: c };
}
function s2kKey(s: ReturnType<typeof s2kRead>, pass: string, len: number) {
  const h = hashOf(s.hash);
  const data = cat(s.salt, enc.encode(pass));
  const out: Uint8Array[] = [];
  for (let i = 0, got = 0; got < len; i++) {
    const ctx = h.create();
    if (i) ctx.update(new Uint8Array(i));
    if (s.type === 3) {
      let left = Math.max(s.count, data.length);
      // Hash the salt+passphrase run in big blocks: the count is often tens of megabytes.
      const block = data.length ? cat(...Array(Math.max(1, Math.floor(65536 / data.length))).fill(data)) : data;
      while (left >= block.length && block.length) {
        ctx.update(block);
        left -= block.length;
      }
      if (left) ctx.update(block.subarray(0, left));
    } else ctx.update(data);
    const d = ctx.digest();
    out.push(d);
    got += d.length;
  }
  return cat(...out).subarray(0, len);
}
const s2kBytes = (salt: Uint8Array, c: number) => cat([3, 8], salt, [c]);
const S2K_COUNT = 0xe0; // 16 MB of SHA-256: a few hundred ms on a phone.

// ---------- keys ----------
export type Algo = "rsa" | "ecdh" | "eddsa" | "other";
export interface KeyPacket {
  created: number;
  algo: number;
  kind: Algo;
  pub: Uint8Array; // the whole public part, for the fingerprint
  n?: Uint8Array;
  e?: Uint8Array;
  point?: Uint8Array; // 0x40 || 32 bytes
  oid?: Uint8Array;
  kdf?: { hash: number; sym: number };
  secret?: Uint8Array; // the secret area as stored
  fingerprint: Uint8Array;
  keyId: Uint8Array;
}
export interface Key {
  primary: KeyPacket;
  users: string[];
  subs: { key: KeyPacket; flags?: number }[];
}

function readKeyPacket(body: Uint8Array, secret: boolean): KeyPacket {
  const r = new Reader(body);
  const v = r.byte();
  if (v !== 4) throw new ToolError(`Only version 4 keys are supported (this is version ${v}).`);
  const created = r.u32();
  const algo = r.byte();
  const k: Partial<KeyPacket> = { created, algo, kind: "other" };
  if (algo === 1 || algo === 2 || algo === 3) {
    k.kind = "rsa";
    k.n = r.mpi().slice();
    k.e = r.mpi().slice();
  } else if (algo === 18 || algo === 22 || algo === 19 || algo === 17 || algo === 16) {
    if (algo === 17 || algo === 16)
      throw new ToolError("DSA and ElGamal keys aren't supported. Use an RSA or Curve25519 key.");
    k.oid = r.take(r.byte()).slice();
    k.point = r.mpi().slice();
    if (algo === 18) {
      const kd = r.take(r.byte());
      k.kdf = { hash: kd[1]!, sym: kd[2]! };
    }
    k.kind = algo === 18 && eq(k.oid, OID_CV25519) ? "ecdh" : algo === 22 && eq(k.oid, OID_ED25519) ? "eddsa" : "other";
  } else if (algo === 25 || algo === 27) {
    throw new ToolError("New-format (RFC 9580) X25519/Ed25519 keys aren't supported yet. Export the key as version 4.");
  }
  const pubLen = r.p;
  k.pub = body.slice(0, pubLen);
  if (secret) k.secret = body.slice(pubLen);
  k.fingerprint = sha1(cat([0x99], u16(pubLen), k.pub));
  k.keyId = k.fingerprint.slice(12);
  return k as KeyPacket;
}

/** Keys from armored or pasted blocks; several keys may follow each other. */
export function readKeys(text: string): Key[] {
  const keys: Key[] = [];
  for (const block of dearmor(text)) {
    if (!/KEY BLOCK/.test(block.type)) continue;
    let cur: Key | null = null;
    let lastSub: Key["subs"][number] | null = null;
    for (const pk of readPackets(block.data)) {
      if (pk.tag === 6 || pk.tag === 5) {
        cur = { primary: readKeyPacket(pk.body, pk.tag === 5), users: [], subs: [] };
        keys.push(cur);
        lastSub = null;
      } else if (!cur) continue;
      else if (pk.tag === 13) cur.users.push(new TextDecoder().decode(pk.body));
      else if (pk.tag === 14 || pk.tag === 7) {
        lastSub = { key: readKeyPacket(pk.body, pk.tag === 7) };
        cur.subs.push(lastSub);
      } else if (pk.tag === 2 && lastSub && pk.body[0] === 4 && pk.body[1] === 0x18)
        lastSub.flags ??= keyFlags(pk.body);
    }
  }
  return keys;
}

function keyFlags(sig: Uint8Array): number | undefined {
  const r = new Reader(sig);
  r.take(4);
  const hashed = new Reader(r.take(r.u16()));
  while (hashed.p < hashed.b.length) {
    let len = hashed.byte();
    if (len >= 192 && len < 255) len = ((len - 192) << 8) + hashed.byte() + 192;
    else if (len === 255) len = hashed.u32();
    const sp = hashed.take(len);
    if ((sp[0]! & 0x7f) === 27) return sp[1];
  }
  return undefined;
}

/** The packet a message to this key is encrypted for. */
function encryptionKey(k: Key): KeyPacket {
  const usable = (p: KeyPacket) => p.kind === "ecdh" || (p.kind === "rsa" && p.algo !== 3);
  const sub = [...k.subs].reverse().find((s) => usable(s.key) && (s.flags === undefined || s.flags & 0x0c));
  if (sub) return sub.key;
  if (k.primary.kind === "rsa" && k.primary.algo !== 3) return k.primary;
  throw new ToolError(`${k.users[0] ?? hex(k.primary.keyId)}: no RSA or Curve25519 encryption key in it.`);
}

export const fingerprintText = (k: KeyPacket) =>
  hex(k.fingerprint)
    .replace(/(.{4})/g, "$1 ")
    .trim();
export const describeKey = (k: Key) => `${k.users[0] ?? "(no name)"} · ${hex(k.primary.keyId)}`;

/** The secret numbers of a key packet, after the passphrase if it has one. */
function unlock(k: KeyPacket, pass: string): Uint8Array[] {
  const r = new Reader(k.secret!);
  const usage = r.byte();
  let plain: Uint8Array;
  if (usage === 0) {
    plain = r.rest();
  } else if (usage === 254 || usage === 255) {
    const sym = r.byte();
    const len = aesKeyLen(sym);
    const s = s2kRead(r);
    const iv = r.take(16);
    if (!pass) throw new ToolError("This private key is locked. Type its passphrase.");
    plain = cfb(s2kKey(s, pass, len), iv).decrypt(r.rest());
    if (usage === 254) {
      const body = plain.subarray(0, plain.length - 20);
      if (!eq(sha1(body), plain.subarray(plain.length - 20)))
        throw new ToolError("Wrong passphrase for the private key.");
      plain = cat(body, [0, 0]);
    } else if (
      sum16(plain.subarray(0, plain.length - 2)) !==
      ((plain[plain.length - 2]! << 8) | plain[plain.length - 1]!)
    )
      throw new ToolError("Wrong passphrase for the private key.");
  } else if (usage === 253) throw new ToolError("AEAD-protected private keys aren't supported yet.");
  else throw new ToolError("This private key uses an old protection scheme that isn't supported.");
  const m = new Reader(plain);
  const count = k.kind === "rsa" ? 4 : 1;
  return Array.from({ length: count }, () => m.mpi().slice());
}

// ---------- making keys ----------
function sigPacket(type: number, signer: KeyPacket, seed: Uint8Array, hashed: number[][], prefix: Uint8Array) {
  const sub = (t: number, data: number[]) => [data.length + 1, t, ...data];
  const hashedBytes = cat(...hashed.map(([t, ...d]) => sub(t!, d)));
  const sigdata = cat([4, type, 22, 8], u16(hashedBytes.length), hashedBytes);
  const digest = sha256(cat(prefix, sigdata, [4, 0xff], u32(sigdata.length)));
  const rs = ed25519.sign(digest, seed);
  const unhashed = cat(sub(16, [...signer.keyId]));
  return packet(
    2,
    cat(sigdata, u16(unhashed.length), unhashed, digest.subarray(0, 2), mpi(rs.subarray(0, 32)), mpi(rs.subarray(32))),
  );
}
const keyHashPrefix = (k: KeyPacket) => cat([0x99], u16(k.pub.length), k.pub);

function secretArea(mpis: Uint8Array, pass: string) {
  if (!pass) return cat([0], mpis, u16(sum16(mpis)));
  const salt = rand(8);
  const iv = rand(16);
  const key = s2kKey(
    { type: 3, hash: 8, salt, count: (16 + (S2K_COUNT & 15)) << ((S2K_COUNT >> 4) + 6), raw: S2K_COUNT },
    pass,
    32,
  );
  return cat([254, 9], s2kBytes(salt, S2K_COUNT), iv, cfb(key, iv).encrypt(cat(mpis, sha1(mpis))));
}

export interface NewKey {
  publicKey: string;
  privateKey: string;
  fingerprint: string;
}

/** An Ed25519 primary key (certify, sign) with a Curve25519 encryption subkey, like `gpg --quick-gen-key`. */
export function generateKey(o: {
  name: string;
  email: string;
  passphrase: string;
  days: number;
  now?: number;
}): NewKey {
  const uid = enc.encode(o.email ? (o.name ? `${o.name} <${o.email}>` : `<${o.email}>`) : o.name);
  const created = Math.floor((o.now ?? Date.now()) / 1000);
  const seed = rand(32);
  const priPub = cat(
    [4],
    u32(created),
    [22, OID_ED25519.length],
    OID_ED25519,
    mpi(cat([0x40], ed25519.getPublicKey(seed))),
  );
  const primary = readKeyPacket(priPub, false);
  const xs = x25519.utils.randomSecretKey();
  xs[0] = xs[0]! & 248;
  xs[31] = (xs[31]! & 127) | 64;
  const subPub = cat(
    [4],
    u32(created),
    [18, OID_CV25519.length],
    OID_CV25519,
    mpi(cat([0x40], x25519.getPublicKey(xs))),
    [3, 1, 8, 7],
  );
  const sub = readKeyPacket(subPub, false);
  const exp = o.days > 0 ? [[9, ...u32(o.days * 86400)]] : [];
  const time = [2, ...u32(created)];
  const issuer = [33, 4, ...primary.fingerprint];
  const cert = sigPacket(
    0x13,
    primary,
    seed,
    [time, issuer, [27, 0x03], ...exp, [11, 9, 8, 7], [21, 8, 10, 9], [22, 2, 1, 0], [30, 0x01]],
    cat(keyHashPrefix(primary), [0xb4], u32(uid.length), uid),
  );
  const bind = sigPacket(
    0x18,
    primary,
    seed,
    [time, issuer, [27, 0x0c], ...exp],
    cat(keyHashPrefix(primary), keyHashPrefix(sub)),
  );
  const uidPk = packet(13, uid);
  const pubBlock = cat(packet(6, priPub), uidPk, cert, packet(14, subPub), bind);
  const secBlock = cat(
    packet(5, cat(priPub, secretArea(mpi(seed), o.passphrase))),
    uidPk,
    cert,
    packet(7, cat(subPub, secretArea(mpi(xs.slice().reverse()), o.passphrase))),
    bind,
  );
  return {
    publicKey: armor("PUBLIC KEY BLOCK", pubBlock),
    privateKey: armor("PRIVATE KEY BLOCK", secBlock),
    fingerprint: fingerprintText(primary),
  };
}

// ---------- session keys ----------
const ANON = enc.encode("Anonymous Sender    ");
function ecdhKek(k: KeyPacket, shared: Uint8Array) {
  const param = cat([k.oid!.length], k.oid!, [18, 3, 1, k.kdf!.hash, k.kdf!.sym], ANON, k.fingerprint);
  return hashOf(k.kdf!.hash)
    .f(cat([0, 0, 0, 1], shared, param))
    .subarray(0, aesKeyLen(k.kdf!.sym));
}
const sessionBlock = (algo: number, key: Uint8Array) => cat([algo], key, u16(sum16(key)));

function pkesk(k: KeyPacket, algo: number, key: Uint8Array) {
  const m = sessionBlock(algo, key);
  if (k.kind === "ecdh") {
    const eph = x25519.utils.randomSecretKey();
    const kek = ecdhKek(k, x25519.getSharedSecret(eph, k.point!.subarray(1)));
    const pad = 8 - (m.length % 8);
    const wrapped = aeskw(kek).encrypt(cat(m, new Array(pad).fill(pad)));
    return packet(1, cat([3], k.keyId, [18], mpi(cat([0x40], x25519.getPublicKey(eph))), [wrapped.length], wrapped));
  }
  const n = big(k.n!);
  const len = k.n!.length;
  if (len < m.length + 11) throw new ToolError("That RSA key is too small.");
  const ps = new Uint8Array(len - m.length - 3);
  for (let i = 0; i < ps.length; i++) while (!ps[i]) ps[i] = rand(1)[0]!;
  const c = modPow(big(cat([0, 2], ps, [0], m)), big(k.e!), n);
  return packet(1, cat([3], k.keyId, [k.algo], mpi(bytesOf(c, len))));
}

function openSession(k: KeyPacket, secret: Uint8Array[], body: Reader): { algo: number; key: Uint8Array } | null {
  let m: Uint8Array;
  if (k.kind === "ecdh") {
    const ephPoint = body.mpi();
    const wrapped = body.take(body.byte());
    const kek = ecdhKek(k, x25519.getSharedSecret(padLeft(secret[0]!, 32).slice().reverse(), ephPoint.subarray(1)));
    let p: Uint8Array;
    try {
      p = aeskw(kek).decrypt(wrapped);
    } catch {
      return null;
    }
    const pad = p[p.length - 1]!;
    if (pad < 1 || pad > 8) return null;
    m = p.subarray(0, p.length - pad);
  } else {
    const [d, p, q, u] = secret.map(big) as [bigint, bigint, bigint, bigint];
    const c = big(body.mpi());
    const m1 = modPow(c, d % (p - 1n), p);
    const m2 = modPow(c, d % (q - 1n), q);
    const h = (((u * (m2 - m1)) % q) + q) % q;
    const em = bytesOf(m1 + p * h, k.n!.length);
    if (em[0] !== 0 || em[1] !== 2) return null;
    const sep = em.indexOf(0, 2);
    if (sep < 10) return null;
    m = em.subarray(sep + 1);
  }
  const key = m.subarray(1, m.length - 2);
  if (sum16(key) !== ((m[m.length - 2]! << 8) | m[m.length - 1]!)) return null;
  return { algo: m[0]!, key: key.slice() };
}

// ---------- messages ----------
function seipd(key: Uint8Array, inner: Uint8Array) {
  const prefix = rand(16);
  const plain = cat(prefix, prefix.subarray(14), inner, [0xd3, 0x14]);
  return packet(18, cat([1], cfb(key, new Uint8Array(16)).encrypt(cat(plain, sha1(plain)))));
}
const literal = (text: string) => packet(11, cat([0x75, 0], u32(Math.floor(Date.now() / 1000)), enc.encode(text)));

export function encryptTo(text: string, keys: Key[]): string {
  if (!keys.length) throw new ToolError("Paste the public key of whoever should read it.");
  const key = rand(32);
  return armor("MESSAGE", cat(...keys.map((k) => pkesk(encryptionKey(k), 9, key)), seipd(key, literal(text))));
}

export function encryptWithPassword(text: string, password: string): string {
  if (!password) throw new ToolError("Type a password to lock it with.");
  const salt = rand(8);
  const key = s2kKey(
    { type: 3, hash: 8, salt, count: (16 + (S2K_COUNT & 15)) << ((S2K_COUNT >> 4) + 6), raw: S2K_COUNT },
    password,
    32,
  );
  return armor("MESSAGE", cat(packet(3, cat([4, 9], s2kBytes(salt, S2K_COUNT))), seipd(key, literal(text))));
}

async function inflate(b: Uint8Array, format: "deflate" | "deflate-raw") {
  const s = new Blob([new Uint8Array(b)]).stream().pipeThrough(new DecompressionStream(format));
  const out = new Uint8Array(await new Response(s).arrayBuffer());
  if (out.length > 64 << 20) throw new ToolError("The message unpacks to over 64 MB.");
  return out;
}

export interface Opened {
  text: string;
  name: string;
  binary: boolean;
  bytes: number;
  signedBy: string[];
  for: string[];
}

async function unpack(b: Uint8Array, out: Opened, depth = 0): Promise<void> {
  if (depth > 4) throw bad("too deeply nested");
  for (const pk of readPackets(b)) {
    if (pk.tag === 8) {
      const a = pk.body[0];
      const data = pk.body.subarray(1);
      if (a === 0) await unpack(data, out, depth + 1);
      else if (a === 1 || a === 2)
        await unpack(await inflate(data, a === 1 ? "deflate-raw" : "deflate"), out, depth + 1);
      else throw new ToolError("This message uses BZip2 compression, which isn't supported.");
    } else if (pk.tag === 11) {
      const r = new Reader(pk.body);
      const format = r.byte();
      out.name = new TextDecoder().decode(r.take(r.byte()));
      r.take(4);
      const data = r.rest();
      out.bytes = data.length;
      try {
        out.text = new TextDecoder("utf-8", { fatal: true }).decode(data);
        if (format === 0x74 || format === 0x75) out.text = out.text.replace(/\r\n/g, "\n");
      } catch {
        out.binary = true;
      }
    } else if (pk.tag === 4) out.signedBy.push(hex(pk.body.subarray(4, 12)));
  }
}

const KEYID_ANY = new Uint8Array(8);

/** Opens a message with private keys (and their passphrase) or with the password it was locked with. */
export async function decrypt(text: string, privateKeys: Key[], pass: string): Promise<Opened> {
  const blocks = dearmor(text).filter((b) => b.type === "MESSAGE");
  if (!blocks.length) throw new ToolError("Paste a message that starts with -----BEGIN PGP MESSAGE-----.");
  const packets = readPackets(blocks[0]!.data);
  const data = packets.find((p) => p.tag === 18 || p.tag === 9 || p.tag === 20);
  if (!data) throw bad("no encrypted data");
  if (data.tag === 9)
    throw new ToolError("This message has no integrity protection, so it isn't opened. Ask for it to be sent again.");
  if (data.tag === 18 && data.body[0] !== 1)
    throw new ToolError("This message uses the RFC 9580 AEAD format, which isn't supported yet.");
  const out: Opened = { text: "", name: "", binary: false, bytes: 0, signedBy: [], for: [] };
  let session: { algo: number; key: Uint8Array } | null = null;
  const secrets = privateKeys.flatMap((k) =>
    [k.primary, ...k.subs.map((s) => s.key)].filter((p) => p.secret && (p.kind === "ecdh" || p.kind === "rsa")),
  );
  let triedKey = false;
  for (const pk of packets) {
    if (session) break;
    const r = new Reader(pk.body);
    if (pk.tag === 1) {
      if (r.byte() !== 3) continue;
      const id = r.take(8);
      const algo = r.byte();
      out.for.push(eq(id, KEYID_ANY) ? "a hidden recipient" : hex(id));
      for (const k of secrets) {
        if (!eq(id, KEYID_ANY) && !eq(id, k.keyId)) continue;
        if ((algo === 18) !== (k.kind === "ecdh")) continue;
        triedKey = true;
        session = openSession(k, unlock(k, pass), new Reader(pk.body.subarray(r.p)));
        if (session) break;
      }
    } else if (pk.tag === 3) {
      if (r.byte() !== 4) continue;
      if (!pass) {
        out.for.push("a password");
        continue;
      }
      const sym = r.byte();
      const k = s2kKey(s2kRead(r), pass, aesKeyLen(sym));
      const esk = r.rest();
      if (!esk.length) session = { algo: sym, key: k };
      else {
        const m = cfb(k, new Uint8Array(16)).decrypt(esk);
        session = { algo: m[0]!, key: m.slice(1) };
      }
      triedKey = true;
    }
  }
  if (!session) {
    if (!triedKey)
      throw new ToolError(
        `None of your keys can open this. It was encrypted for ${[...new Set(out.for)].join(", ") || "someone else"}.`,
      );
    throw new ToolError("This key can't open the message.");
  }
  if (session.key.length !== aesKeyLen(session.algo)) throw new ToolError("Wrong password, or the message is damaged.");
  if (data.tag === 20) {
    await unpack(ocbPacket(session.key, data.body), out);
    return out;
  }
  const plain = cfb(session.key, new Uint8Array(16)).decrypt(data.body.subarray(1));
  if (plain.length < 40 || plain[14] !== plain[16] || plain[15] !== plain[17])
    throw new ToolError("Wrong password or key, or the message is damaged.");
  const mdcAt = plain.length - 22;
  if (
    plain[mdcAt] !== 0xd3 ||
    plain[mdcAt + 1] !== 0x14 ||
    !eq(sha1(plain.subarray(0, mdcAt + 2)), plain.subarray(mdcAt + 2))
  )
    throw new ToolError("The message was changed after it was encrypted, so it isn't opened.");
  await unpack(plain.subarray(18, mdcAt), out);
  return out;
}

// ---------- OCB (GnuPG 2.4's default for its own keys: the LibrePGP "OCB encrypted data" packet) ----------
const xor = (a: Uint8Array, b: Uint8Array) => a.map((x, i) => x ^ b[i]!);
function dbl(b: Uint8Array) {
  const out = new Uint8Array(16);
  for (let i = 0; i < 16; i++) out[i] = ((b[i]! << 1) | (i < 15 ? b[i + 1]! >> 7 : 0)) & 255;
  if (b[0]! & 0x80) out[15]! ^= 0x87;
  return out;
}
const ntz = (i: number) => 31 - Math.clz32(i & -i);

/** RFC 7253 OCB-AES decryption (nonce up to 15 bytes) and a 16-byte tag at the end of `ct`. */
export function ocbDecrypt(key: Uint8Array, nonce: Uint8Array, ct: Uint8Array, ad: Uint8Array): Uint8Array {
  const E = (b: Uint8Array) => ecb(key, { disablePadding: true }).encrypt(b);
  const D = (b: Uint8Array) => ecb(key, { disablePadding: true }).decrypt(b);
  if (ct.length < 16) throw bad("an encrypted chunk is cut short");
  const tag = ct.subarray(ct.length - 16);
  const c = ct.subarray(0, ct.length - 16);
  const lStar = E(new Uint8Array(16));
  const lDollar = dbl(lStar);
  const L = [dbl(lDollar)];
  const l = (i: number) => {
    while (L.length <= i) L.push(dbl(L.at(-1)!));
    return L[i]!;
  };
  // Offset from the nonce.
  const n = cat(new Uint8Array(15 - nonce.length), [0x01], nonce);
  const bottom = n[15]! & 0x3f;
  const top = n.slice();
  top[15]! &= 0xc0;
  const ktop = E(top);
  const stretch = cat(ktop, xor(ktop.subarray(0, 8), ktop.subarray(1, 9)));
  const byte = bottom >> 3;
  const bit = bottom & 7;
  let off = new Uint8Array(16);
  for (let i = 0; i < 16; i++)
    off[i] = ((stretch[i + byte]! << bit) | (bit ? stretch[i + byte + 1]! >> (8 - bit) : 0)) & 255;
  // Full blocks, deciphered in one batch.
  const m = c.length >> 4;
  const offs: Uint8Array[] = [];
  for (let i = 1; i <= m; i++) {
    off = xor(off, l(ntz(i)));
    offs.push(off);
  }
  const masked = new Uint8Array(m * 16);
  for (let i = 0; i < m; i++) masked.set(xor(c.subarray(i * 16, i * 16 + 16), offs[i]!), i * 16);
  const plain = new Uint8Array(c.length);
  const dec = m ? D(masked) : masked;
  let sum = new Uint8Array(16);
  for (let i = 0; i < m; i++) {
    const p = xor(dec.subarray(i * 16, i * 16 + 16), offs[i]!);
    plain.set(p, i * 16);
    sum = xor(sum, p);
  }
  const rest = c.length - m * 16;
  if (rest) {
    off = xor(off, lStar);
    const pad = E(off);
    const p = c.subarray(m * 16).map((x, i) => x ^ pad[i]!);
    plain.set(p, m * 16);
    const block = new Uint8Array(16);
    block.set(p);
    block[rest] = 0x80;
    sum = xor(sum, block);
  }
  let want = E(xor(xor(sum, off), lDollar));
  // HASH(K, A)
  let aOff = new Uint8Array(16);
  let aSum = new Uint8Array(16);
  const am = ad.length >> 4;
  for (let i = 1; i <= am; i++) {
    aOff = xor(aOff, l(ntz(i)));
    aSum = xor(aSum, E(xor(ad.subarray((i - 1) * 16, i * 16), aOff)));
  }
  if (ad.length % 16) {
    aOff = xor(aOff, lStar);
    const block = new Uint8Array(16);
    block.set(ad.subarray(am * 16));
    block[ad.length % 16] = 0x80;
    aSum = xor(aSum, E(xor(block, aOff)));
  }
  want = xor(want, aSum);
  let diff = 0;
  for (let i = 0; i < 16; i++) diff |= want[i]! ^ tag[i]!;
  if (diff)
    throw new ToolError("The message was changed after it was encrypted, or the key is wrong, so it isn't opened.");
  return plain;
}

/** Chunks of an OCB packet: each chunk's nonce is the IV with the chunk index xored into its last 8 bytes. */
function ocbPacket(key: Uint8Array, body: Uint8Array): Uint8Array {
  const r = new Reader(body);
  const [v, sym, aead, cb] = [r.byte(), r.byte(), r.byte(), r.byte()];
  if (v !== 1) throw bad("unknown AEAD packet version");
  if (aead !== 2) throw new ToolError("This message uses EAX, which isn't supported; only OCB is.");
  if (key.length !== aesKeyLen(sym)) throw new ToolError("Wrong password or key.");
  if (cb > 16) throw bad("chunk size too large");
  const iv = r.take(15);
  const size = 1 << (cb + 6);
  const data = r.rest();
  const head = [0xd4, v, sym, aead, cb];
  const nonce = (i: number) => {
    const n = iv.slice();
    const idx = u32(Math.floor(i / 2 ** 32)).concat(u32(i >>> 0));
    for (let k = 0; k < 8; k++) n[7 + k]! ^= idx[k]!;
    return n;
  };
  const parts: Uint8Array[] = [];
  let at = 0;
  let i = 0;
  let total = 0;
  // The last 16 bytes are the final tag; every chunk before them carries its own tag.
  while (at < data.length - 16) {
    const end = Math.min(at + size + 16, data.length - 16);
    const idx = u32(Math.floor(i / 2 ** 32)).concat(u32(i >>> 0));
    const p = ocbDecrypt(key, nonce(i), data.subarray(at, end), cat(head, idx));
    parts.push(p);
    total += p.length;
    at = end;
    i++;
  }
  const idx = u32(Math.floor(i / 2 ** 32)).concat(u32(i >>> 0));
  const len = u32(Math.floor(total / 2 ** 32)).concat(u32(total >>> 0));
  ocbDecrypt(key, nonce(i), data.subarray(data.length - 16), cat(head, idx, len));
  return cat(...parts);
}
