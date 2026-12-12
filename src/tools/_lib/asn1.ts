// DER (ASN.1) reading and writing, enough for X.509 certificates, CSRs and keys.
import { ToolError } from "../../core/types";

export type Asn = { tag: number; cls: number; cons: boolean; v: Uint8Array; raw: Uint8Array; kids: Asn[] };

/** Parses one DER element at `at`; constructed elements get their children. */
export function readDer(b: Uint8Array, at = 0, depth = 0): Asn & { end: number } {
  if (depth > 40) throw new ToolError("The data nests too deeply to be a certificate.");
  if (at + 2 > b.length) throw new ToolError("The DER data ends too early.");
  const first = b[at]!;
  let p = at + 1;
  let tag = first & 0x1f;
  if (tag === 0x1f) {
    tag = 0;
    for (let k = 0; k < 4 && p < b.length; k++) {
      const x = b[p++]!;
      tag = tag * 128 + (x & 0x7f);
      if (!(x & 0x80)) break;
    }
  }
  let len = b[p++]!;
  if (len === 0x80) throw new ToolError("Indefinite lengths aren't DER.");
  if (len & 0x80) {
    const n = len & 0x7f;
    if (n > 4) throw new ToolError("A DER length is too long.");
    len = 0;
    for (let k = 0; k < n; k++) len = len * 256 + b[p++]!;
  }
  const end = p + len;
  if (end > b.length) throw new ToolError("The DER data ends too early.");
  const v = b.subarray(p, end);
  const cons = !!(first & 0x20);
  const kids: Asn[] = [];
  if (cons)
    for (let q = 0; q < v.length;) {
      const k = readDer(v, q, depth + 1);
      kids.push(k);
      q = k.end;
    }
  return { tag, cls: first >> 6, cons, v, raw: b.subarray(at, end), kids, end };
}

export function oidText(v: Uint8Array): string {
  const out: number[] = [];
  let n = 0;
  v.forEach((x, i) => {
    n = n * 128 + (x & 0x7f);
    if (!(x & 0x80)) {
      if (!out.length) out.push(n < 80 ? Math.floor(n / 40) : 2, n < 80 ? n % 40 : n - 80);
      else out.push(n);
      n = 0;
    }
    void i;
  });
  return out.join(".");
}

export function timeText(a: Asn): Date {
  const s = new TextDecoder().decode(a.v);
  const m = /^(\d{2}|\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?Z$/.exec(s);
  if (!m) throw new ToolError(`Unreadable time ${s}.`);
  let y = Number(m[1]);
  if (m[1]!.length === 2) y += y < 50 ? 2000 : 1900;
  return new Date(Date.UTC(y, Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6] ?? 0)));
}

export function strText(a: Asn): string {
  if (a.tag === 30) {
    let s = "";
    for (let i = 0; i + 1 < a.v.length; i += 2) s += String.fromCharCode((a.v[i]! << 8) | a.v[i + 1]!);
    return s;
  }
  return a.tag === 20 ? String.fromCharCode(...a.v) : new TextDecoder().decode(a.v);
}

// ---------- writing ----------
const len = (n: number) =>
  n < 128 ? [n] : n < 256 ? [0x81, n] : n < 65536 ? [0x82, n >> 8, n & 255] : [0x83, n >> 16, (n >> 8) & 255, n & 255];
export function der(tag: number, content: Uint8Array | Uint8Array[]): Uint8Array {
  const c = content instanceof Uint8Array ? content : concat(content);
  return concat([new Uint8Array([tag, ...len(c.length)]), c]);
}
export function concat(parts: Uint8Array[]) {
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}
export const seq = (...k: Uint8Array[]) => der(0x30, k);
export const set = (...k: Uint8Array[]) => der(0x31, k);
export const NULL = new Uint8Array([5, 0]);
export function oid(s: string) {
  const n = s.split(".").map(Number);
  const bytes = [n[0]! * 40 + n[1]!];
  for (const x of n.slice(2)) {
    const b = [x & 0x7f];
    for (let y = Math.floor(x / 128); y > 0; y = Math.floor(y / 128)) b.unshift((y & 0x7f) | 0x80);
    bytes.push(...b);
  }
  return der(6, new Uint8Array(bytes));
}
/** A non-negative INTEGER from big-endian bytes. */
export function uint(b: Uint8Array) {
  let i = 0;
  while (i < b.length - 1 && b[i] === 0 && !(b[i + 1]! & 0x80)) i++;
  const t = b.subarray(i);
  return der(2, t[0]! & 0x80 ? concat([new Uint8Array([0]), t]) : t);
}
export const small = (n: number) => der(2, new Uint8Array([n]));
export const utf8Str = (s: string) => der(12, new TextEncoder().encode(s));
export const printable = (s: string) => der(19, new TextEncoder().encode(s));
export const ia5 = (s: string) => der(22, new TextEncoder().encode(s));
export const octet = (b: Uint8Array) => der(4, b);
export const bits = (b: Uint8Array, unused = 0) => der(3, concat([new Uint8Array([unused]), b]));
export const ctx = (n: number, b: Uint8Array | Uint8Array[], cons = true) => der((cons ? 0xa0 : 0x80) | n, b);
export function time(d: Date) {
  const p = (x: number) => String(x).padStart(2, "0");
  const y = d.getUTCFullYear();
  const body = `${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}Z`;
  // RFC 5280: UTCTime until 2049, GeneralizedTime from 2050.
  return y < 2050
    ? der(23, new TextEncoder().encode(p(y % 100) + body))
    : der(24, new TextEncoder().encode(String(y) + body));
}
