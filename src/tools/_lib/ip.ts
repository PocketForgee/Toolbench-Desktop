// IPv4 and IPv6 addresses as numbers, for the converter and the subnet tools.
import { ToolError } from "../../core/types";

export function parseV4(text: string): number {
  const s = text.trim();
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(s)) {
    const p = s.split(".").map(Number);
    if (p.some((x) => x > 255)) throw new ToolError(`${s}: each part must be 0–255.`);
    return ((p[0]! << 24) | (p[1]! << 16) | (p[2]! << 8) | p[3]!) >>> 0;
  }
  if (/^[01]{8}(\.[01]{8}){3}$/.test(s)) return parseInt(s.replace(/\./g, ""), 2) >>> 0;
  if (/^0x[0-9a-f]{1,8}$/i.test(s)) return parseInt(s, 16) >>> 0;
  if (/^\d{1,10}$/.test(s) && Number(s) <= 0xffffffff) return Number(s);
  throw new ToolError(`“${s.slice(0, 45)}” isn't an IPv4 address. Use 192.168.1.1, 3232235777 or 0xC0A80101.`);
}

export const formatV4 = (n: number) => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join(".");

export function parseV6(text: string): bigint {
  let s = text
    .trim()
    .replace(/^\[|\]$/g, "")
    .replace(/%.*$/, "");
  // A dotted IPv4 tail (::ffff:1.2.3.4) becomes two hex groups.
  const tail = /(\d{1,3}(?:\.\d{1,3}){3})$/.exec(s);
  if (tail) {
    const n = parseV4(tail[1]!);
    s = s.slice(0, -tail[1]!.length) + `${(n >>> 16).toString(16)}:${(n & 0xffff).toString(16)}`;
  }
  const bad = () => new ToolError(`“${text.trim().slice(0, 45)}” isn't an IPv6 address.`);
  const halves = s.split("::");
  if (halves.length > 2) throw bad();
  const part = (h: string) => (h ? h.split(":") : []);
  const head = part(halves[0]!);
  const rest = halves.length === 2 ? part(halves[1]!) : [];
  const fill = 8 - head.length - rest.length;
  if ((halves.length === 2 && fill < 1) || (halves.length === 1 && head.length !== 8)) throw bad();
  const groups = [...head, ...Array<string>(halves.length === 2 ? fill : 0).fill("0"), ...rest];
  let n = 0n;
  for (const g of groups) {
    if (!/^[0-9a-f]{1,4}$/i.test(g)) throw bad();
    n = (n << 16n) | BigInt(parseInt(g, 16));
  }
  return n;
}

const groupsOf = (n: bigint) => Array.from({ length: 8 }, (_, i) => Number((n >> BigInt(112 - i * 16)) & 0xffffn));

export const expandV6 = (n: bigint) =>
  groupsOf(n)
    .map((g) => g.toString(16).padStart(4, "0"))
    .join(":");

/** RFC 5952: lower case, leading zeros dropped, the longest run of two or more zero groups as ::. */
export function compressV6(n: bigint): string {
  const g = groupsOf(n);
  let best = -1,
    len = 0;
  for (let i = 0; i < 8;) {
    if (g[i] !== 0) {
      i++;
      continue;
    }
    let j = i;
    while (j < 8 && g[j] === 0) j++;
    if (j - i > len && j - i >= 2) [best, len] = [i, j - i];
    i = j;
  }
  const hex = g.map((x) => x.toString(16));
  if (best < 0) return hex.join(":");
  return `${hex.slice(0, best).join(":")}::${hex.slice(best + len).join(":")}`;
}

const inV4 = (n: number, base: string, bits: number) =>
  bits === 0 || n >>> (32 - bits) === parseV4(base) >>> (32 - bits);

export function kindV4(n: number): string {
  const ranges: [string, number, string][] = [
    ["0.0.0.0", 8, "This network (unspecified)"],
    ["10.0.0.0", 8, "Private (RFC 1918)"],
    ["100.64.0.0", 10, "Carrier-grade NAT (RFC 6598)"],
    ["127.0.0.0", 8, "Loopback"],
    ["169.254.0.0", 16, "Link-local"],
    ["172.16.0.0", 12, "Private (RFC 1918)"],
    ["192.0.2.0", 24, "Documentation (TEST-NET-1)"],
    ["192.168.0.0", 16, "Private (RFC 1918)"],
    ["198.18.0.0", 15, "Benchmarking"],
    ["198.51.100.0", 24, "Documentation (TEST-NET-2)"],
    ["203.0.113.0", 24, "Documentation (TEST-NET-3)"],
    ["224.0.0.0", 4, "Multicast"],
    ["255.255.255.255", 32, "Broadcast"],
    ["240.0.0.0", 4, "Reserved"],
  ];
  return ranges.find(([b, bits]) => inV4(n, b, bits))?.[2] ?? "Public";
}

export function kindV6(n: bigint): string {
  const top = (bits: number) => n >> BigInt(128 - bits);
  if (n === 0n) return "Unspecified";
  if (n === 1n) return "Loopback";
  if (top(96) === 0xffffn) return "IPv4-mapped";
  if (top(32) === 0x20010db8n) return "Documentation";
  if (top(10) === 0x3fan) return "Link-local";
  if (top(7) === 0x7en) return "Unique local (private)";
  if (top(8) === 0xffn) return "Multicast";
  if (top(3) === 1n) return "Global unicast";
  return "Reserved";
}

// ---------- IPv4 networks ----------
export type Net4 = { addr: number; prefix: number; network: number; broadcast: number; mask: number };

/** "10.1.2.3/24", "10.1.2.3 255.255.255.0" or a bare address (/32). */
export function parseCidr4(text: string): Net4 {
  const s = text.trim();
  const m = /^(\S+?)\s*(?:\/\s*(\d{1,2})|\s+(\d{1,3}(?:\.\d{1,3}){3}))?$/.exec(s);
  if (!m) throw new ToolError(`“${s.slice(0, 45)}” isn't an address with a prefix, like 192.168.1.0/24.`);
  const addr = parseV4(m[1]!);
  let prefix = 32;
  if (m[2] !== undefined) {
    prefix = Number(m[2]);
    if (prefix > 32) throw new ToolError("The prefix after / must be 0–32.");
  } else if (m[3]) {
    const mask = parseV4(m[3]);
    const inv = ~mask >>> 0;
    if ((inv & (inv + 1)) !== 0) throw new ToolError(`${m[3]} isn't a valid netmask: its 1 bits must come first.`);
    prefix = 32 - Math.log2(inv + 1);
  }
  const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
  const network = (addr & mask) >>> 0;
  return { addr, prefix, network, broadcast: (network | (~mask >>> 0)) >>> 0, mask };
}

/** The fewest CIDR blocks covering lo..hi exactly. Plain arithmetic: bit operators break past 2^31. */
export function rangeToCidrs(lo: number, hi: number): string[] {
  const out: string[] = [];
  let cur = lo;
  while (cur <= hi) {
    // Largest block aligned at cur that doesn't pass hi.
    let size = 1;
    while (size < 2 ** 32 && cur % (size * 2) === 0) size *= 2;
    while (cur + size - 1 > hi) size /= 2;
    out.push(`${formatV4(cur)}/${32 - Math.log2(size)}`);
    cur += size;
  }
  return out;
}
