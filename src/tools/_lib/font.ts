// OpenType reading: TTF, OTF (CFF), TTC (first font) and WOFF; names, character map, metrics and outlines as SVG paths.
import { ToolError } from "../../core/types";

export interface Font {
  tables: Map<string, Uint8Array>;
  flavor: "TrueType" | "CFF";
  container: string;
}

const tag = (b: Uint8Array, o: number) => String.fromCharCode(b[o]!, b[o + 1]!, b[o + 2]!, b[o + 3]!);
const dv = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength);

async function inflate(b: Uint8Array): Promise<Uint8Array> {
  const s = new Blob([new Uint8Array(b)]).stream().pipeThrough(new DecompressionStream("deflate"));
  return new Uint8Array(await new Response(s).arrayBuffer());
}

export async function readFont(b: Uint8Array): Promise<Font> {
  if (b.length < 12) throw new ToolError("This file is too short to be a font.");
  const d = dv(b);
  const sig = tag(b, 0);
  const tables = new Map<string, Uint8Array>();
  let container = "TTF/OTF";
  if (sig === "wOF2")
    throw new ToolError("WOFF2 fonts are Brotli-packed. Turn it into TTF with Font Converter, then open that.");
  if (sig === "wOFF") {
    container = "WOFF";
    const n = d.getUint16(12);
    for (let i = 0; i < n; i++) {
      const e = 44 + i * 20;
      if (e + 20 > b.length) throw new ToolError("The WOFF table list is cut short.");
      const [off, comp, orig] = [d.getUint32(e + 4), d.getUint32(e + 8), d.getUint32(e + 12)];
      if (off + comp > b.length) throw new ToolError("A WOFF table runs past the end of the file.");
      const raw = b.subarray(off, off + comp);
      tables.set(
        tag(b, e),
        comp < orig
          ? await inflate(raw).catch(() => {
              throw new ToolError("A WOFF table can't be unpacked.");
            })
          : raw,
      );
    }
  } else {
    let base = 0;
    if (sig === "ttcf") {
      container = "TrueType Collection (first font)";
      base = d.getUint32(12);
    }
    const v = d.getUint32(base);
    if (v !== 0x00010000 && tag(b, base) !== "OTTO" && tag(b, base) !== "true")
      throw new ToolError("This isn't a font: TTF, OTF, TTC or WOFF.");
    const n = d.getUint16(base + 4);
    for (let i = 0; i < n; i++) {
      const e = base + 12 + i * 16;
      if (e + 16 > b.length) throw new ToolError("The font's table list is cut short.");
      const [off, len] = [d.getUint32(e + 8), d.getUint32(e + 12)];
      if (off + len > b.length) throw new ToolError("A font table runs past the end of the file.");
      tables.set(tag(b, e), b.subarray(off, off + len));
    }
  }
  for (const t of ["head", "cmap", "maxp"]) if (!tables.has(t)) throw new ToolError(`The font has no ${t} table.`);
  const flavor = tables.has("CFF ") ? "CFF" : "TrueType";
  if (flavor === "TrueType" && !(tables.has("glyf") && tables.has("loca")))
    throw new ToolError(tables.has("CFF2") ? "CFF2 variable fonts aren't supported yet." : "The font has no outlines.");
  return { tables, flavor, container };
}

export function names(f: Font): Map<number, string> {
  const out = new Map<number, string>();
  const t = f.tables.get("name");
  if (!t || t.length < 6) return out;
  const d = dv(t);
  const n = d.getUint16(2),
    store = d.getUint16(4);
  const rank = new Map<number, number>();
  for (let i = 0; i < n && 6 + i * 12 + 12 <= t.length; i++) {
    const e = 6 + i * 12;
    const [plat, enc, lang, id, len, off] = [0, 2, 4, 6, 8, 10].map((k) => d.getUint16(e + k)) as [
      number,
      number,
      number,
      number,
      number,
      number,
    ];
    const raw = t.subarray(store + off, store + off + len);
    let r: number, s: string;
    if (plat === 3 && (enc === 1 || enc === 10)) {
      r = lang === 0x409 ? 3 : 2;
      s = "";
      for (let k = 0; k + 1 < raw.length; k += 2) s += String.fromCharCode((raw[k]! << 8) | raw[k + 1]!);
    } else if (plat === 1 && enc === 0) {
      r = 1;
      s = String.fromCharCode(...raw);
    } else continue;
    if (r > (rank.get(id) ?? 0)) {
      rank.set(id, r);
      out.set(id, s.trim());
    }
  }
  return out;
}

/** Code point → glyph id, from the best Unicode subtable (format 12, else 4). */
export function cmap(f: Font): Map<number, number> {
  const t = f.tables.get("cmap")!;
  const d = dv(t);
  const out = new Map<number, number>();
  let best = -1,
    at = 0;
  for (let i = 0; i < d.getUint16(2) && 4 + i * 8 + 8 <= t.length; i++) {
    const [p, e, off] = [d.getUint16(4 + i * 8), d.getUint16(6 + i * 8), d.getUint32(8 + i * 8)];
    if (off + 2 > t.length) continue;
    const fmt = d.getUint16(off);
    const score =
      fmt === 12 && (p === 0 || (p === 3 && e === 10)) ? 3 : fmt === 4 && (p === 0 || (p === 3 && e === 1)) ? 2 : 0;
    if (score > best) [best, at] = [score, off];
  }
  if (best <= 0) throw new ToolError("The font has no Unicode character map.");
  if (d.getUint16(at) === 4) {
    const seg = d.getUint16(at + 6) / 2;
    const ends = at + 14,
      starts = ends + seg * 2 + 2,
      deltas = starts + seg * 2,
      ranges = deltas + seg * 2;
    for (let s = 0; s < seg; s++) {
      const [end, start, delta, ro] = [
        d.getUint16(ends + s * 2),
        d.getUint16(starts + s * 2),
        d.getInt16(deltas + s * 2),
        d.getUint16(ranges + s * 2),
      ];
      for (let c = start; c <= end && c !== 0xffff; c++) {
        let g: number;
        if (ro === 0) g = (c + delta) & 0xffff;
        else {
          const p = ranges + s * 2 + ro + (c - start) * 2;
          if (p + 2 > t.length) continue;
          g = d.getUint16(p);
          if (g) g = (g + delta) & 0xffff;
        }
        if (g) out.set(c, g);
      }
    }
  } else {
    const n = d.getUint32(at + 12);
    for (let i = 0; i < n && at + 16 + i * 12 + 12 <= t.length; i++) {
      const e = at + 16 + i * 12;
      const [s, end, g] = [d.getUint32(e), d.getUint32(e + 4), d.getUint32(e + 8)];
      for (let c = s; c <= end && c - s < 0x30000; c++) out.set(c, g + c - s);
    }
  }
  return out;
}

export function metrics(f: Font) {
  const h = dv(f.tables.get("head")!);
  const m = dv(f.tables.get("maxp")!);
  const hh = f.tables.get("hhea");
  const os2 = f.tables.get("OS/2");
  return {
    upm: h.getUint16(18),
    glyphs: m.getUint16(4),
    longLoca: h.getInt16(50) === 1,
    ascender: hh ? dv(hh).getInt16(4) : h.getInt16(42),
    descender: hh ? dv(hh).getInt16(6) : h.getInt16(38),
    weight: os2 && os2.length > 6 ? dv(os2).getUint16(4) : undefined,
    embedding: os2 && os2.length > 10 ? dv(os2).getUint16(8) : undefined,
    numHMetrics: hh ? dv(hh).getUint16(34) : 0,
  };
}

export function advance(f: Font, gid: number) {
  const t = f.tables.get("hmtx");
  const n = metrics(f).numHMetrics;
  if (!t || !n) return metrics(f).upm;
  const i = Math.min(gid, n - 1) * 4;
  return i + 2 <= t.length ? dv(t).getUint16(i) : 0;
}

// ---------- outlines (y up, font units) ----------
type P = { d: string[] };
const num = (n: number) => String(Math.round(n * 100) / 100);
const M = (p: P, x: number, y: number) => p.d.push(`M${num(x)} ${num(y)}`);
const L = (p: P, x: number, y: number) => p.d.push(`L${num(x)} ${num(y)}`);
const Q = (p: P, a: number, b: number, x: number, y: number) => p.d.push(`Q${num(a)} ${num(b)} ${num(x)} ${num(y)}`);
const C = (p: P, a: number, b: number, c: number, e: number, x: number, y: number) =>
  p.d.push(`C${num(a)} ${num(b)} ${num(c)} ${num(e)} ${num(x)} ${num(y)}`);

function glyf(f: Font, gid: number, p: P, m: number[] = [1, 0, 0, 1, 0, 0], depth = 0) {
  if (depth > 8) return;
  const loca = dv(f.tables.get("loca")!);
  const g = f.tables.get("glyf")!;
  const long = metrics(f).longLoca;
  const at = (i: number) => (long ? loca.getUint32(i * 4) : loca.getUint16(i * 2) * 2);
  if ((long ? (gid + 1) * 4 + 4 : (gid + 1) * 2 + 2) > loca.byteLength) return;
  const [s, e] = [at(gid), at(gid + 1)];
  if (e <= s || e > g.length) return;
  const d = new DataView(g.buffer, g.byteOffset + s, e - s);
  const nc = d.getInt16(0);
  const tx = (x: number, y: number): [number, number] => [m[0]! * x + m[2]! * y + m[4]!, m[1]! * x + m[3]! * y + m[5]!];
  if (nc >= 0) {
    const endPts = Array.from({ length: nc }, (_, i) => d.getUint16(10 + i * 2));
    const n = (endPts.at(-1) ?? -1) + 1;
    let o = 10 + nc * 2;
    o += 2 + d.getUint16(o);
    const flags: number[] = [];
    while (flags.length < n) {
      const fl = d.getUint8(o++);
      flags.push(fl);
      if (fl & 8) for (let r = d.getUint8(o++); r > 0; r--) flags.push(fl);
    }
    const coords = (short: number, same: number) => {
      let v = 0;
      return flags.slice(0, n).map((fl) => {
        if (fl & short) {
          const x = d.getUint8(o++);
          v += fl & same ? x : -x;
        } else if (!(fl & same)) {
          v += d.getInt16(o);
          o += 2;
        }
        return v;
      });
    };
    const xs = coords(2, 16),
      ys = coords(4, 32);
    let start = 0;
    for (const end of endPts) {
      const pts = Array.from({ length: end - start + 1 }, (_, k) => ({
        x: xs[start + k]!,
        y: ys[start + k]!,
        on: !!(flags[start + k]! & 1),
      }));
      start = end + 1;
      if (!pts.length) continue;
      // Start on an on-curve point; if none, at the midpoint of the first two.
      const first = pts.findIndex((q) => q.on);
      const ring = first < 0 ? pts : [...pts.slice(first), ...pts.slice(0, first)];
      const s0 =
        first < 0
          ? { x: (pts[0]!.x + pts[1 % pts.length]!.x) / 2, y: (pts[0]!.y + pts[1 % pts.length]!.y) / 2, on: true }
          : ring[0]!;
      M(p, ...tx(s0.x, s0.y));
      let ctrl: { x: number; y: number } | null = null;
      for (const q of [...ring.slice(first < 0 ? 0 : 1), s0]) {
        if (q.on) {
          if (ctrl) Q(p, ...tx(ctrl.x, ctrl.y), ...tx(q.x, q.y));
          else L(p, ...tx(q.x, q.y));
          ctrl = null;
        } else {
          if (ctrl) {
            const mx = (ctrl.x + q.x) / 2,
              my = (ctrl.y + q.y) / 2;
            Q(p, ...tx(ctrl.x, ctrl.y), ...tx(mx, my));
          }
          ctrl = q;
        }
      }
      p.d.push("Z");
    }
    return;
  }
  // Composite: each part with its offset and scale.
  let o = 10;
  for (let more = true; more && o + 4 <= d.byteLength;) {
    const fl = d.getUint16(o),
      part = d.getUint16(o + 2);
    o += 4;
    let dx: number, dy: number;
    if (fl & 1) {
      [dx, dy] = [d.getInt16(o), d.getInt16(o + 2)];
      o += 4;
    } else {
      [dx, dy] = [d.getInt8(o), d.getInt8(o + 1)];
      o += 2;
    }
    if (!(fl & 2)) dx = dy = 0; // point matching: rare, drawn unshifted
    let [a, b, c, e] = [1, 0, 0, 1];
    const f2 = (k: number) => d.getInt16(k) / 16384;
    if (fl & 8) {
      a = e = f2(o);
      o += 2;
    } else if (fl & 0x40) {
      [a, e] = [f2(o), f2(o + 2)];
      o += 4;
    } else if (fl & 0x80) {
      [a, b, c, e] = [f2(o), f2(o + 2), f2(o + 4), f2(o + 6)];
      o += 8;
    }
    const mm = [
      m[0]! * a + m[2]! * b,
      m[1]! * a + m[3]! * b,
      m[0]! * c + m[2]! * e,
      m[1]! * c + m[3]! * e,
      m[0]! * dx + m[2]! * dy + m[4]!,
      m[1]! * dx + m[3]! * dy + m[5]!,
    ];
    glyf(f, part, p, mm, depth + 1);
    more = !!(fl & 0x20);
  }
}

// ---------- CFF ----------
interface Cff {
  charStrings: Uint8Array[];
  gsubrs: Uint8Array[];
  subrs: (gid: number) => Uint8Array[];
}
const cffCache = new WeakMap<Font, Cff>();

function index(b: Uint8Array, at: number): [Uint8Array[], number] {
  const d = dv(b);
  const n = d.getUint16(at);
  if (!n) return [[], at + 2];
  const os = b[at + 2]!;
  const off = (i: number) => {
    let v = 0;
    for (let k = 0; k < os; k++) v = v * 256 + b[at + 3 + i * os + k]!;
    return v;
  };
  const base = at + 2 + (n + 1) * os;
  const items = Array.from({ length: n }, (_, i) => b.subarray(base + off(i), base + off(i + 1)));
  return [items, base + off(n)];
}

/** CFF's one- and two-byte integers (32–254). */
function small(b: Uint8Array, i: number): [number, number] {
  const v = b[i]!;
  if (v <= 246) return [v - 139, 1];
  if (v <= 250) return [(v - 247) * 256 + (b[i + 1] ?? 0) + 108, 2];
  return [-(v - 251) * 256 - (b[i + 1] ?? 0) - 108, 2];
}

function dict(b: Uint8Array): Map<number, number[]> {
  const out = new Map<number, number[]>();
  let ops: number[] = [];
  for (let i = 0; i < b.length;) {
    const v = b[i]!;
    if (v <= 21) {
      const op = v === 12 ? 1200 + b[i + 1]! : v;
      i += v === 12 ? 2 : 1;
      out.set(op, ops);
      ops = [];
    } else if (v === 28) {
      ops.push(dv(b).getInt16(i + 1));
      i += 3;
    } else if (v === 29) {
      ops.push(dv(b).getInt32(i + 1));
      i += 5;
    } else if (v === 30) {
      let s = "";
      for (i++; i < b.length; i++) {
        const nib = [b[i]! >> 4, b[i]! & 15];
        let end = false;
        for (const x of nib) {
          if (x === 15) end = true;
          else s += ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "E", "E-", "", "-"][x];
        }
        if (end) break;
      }
      i++;
      ops.push(parseFloat(s));
    } else if (v >= 32 && v <= 254) {
      const [n, len] = small(b, i);
      ops.push(n);
      i += len;
    } else i++;
  }
  return out;
}

function cff(f: Font): Cff {
  const hit = cffCache.get(f);
  if (hit) return hit;
  const b = f.tables.get("CFF ")!;
  const [, a1] = index(b, b[2]!);
  const [tops, a2] = index(b, a1);
  const [, a3] = index(b, a2);
  const [gsubrs] = index(b, a3);
  const top = dict(tops[0] ?? new Uint8Array());
  const cs = top.get(17)?.[0];
  if (cs === undefined) throw new ToolError("The CFF outlines have no glyph list.");
  const [charStrings] = index(b, cs);
  const privSubrs = (p: number[] | undefined) => {
    if (!p || p.length < 2) return [];
    const [size, off] = p as [number, number];
    const pd = dict(b.subarray(off, off + size));
    const s = pd.get(19)?.[0];
    return s === undefined ? [] : index(b, off + s)[0];
  };
  let subrs: (gid: number) => Uint8Array[];
  const fdArray = top.get(1236)?.[0],
    fdSelect = top.get(1237)?.[0];
  if (fdArray !== undefined && fdSelect !== undefined) {
    const fds = index(b, fdArray)[0].map((x) => privSubrs(dict(x).get(18)));
    const fmt = b[fdSelect]!;
    const d = dv(b);
    const pick = (gid: number) => {
      if (fmt === 0) return b[fdSelect + 1 + gid] ?? 0;
      const n = d.getUint16(fdSelect + 1);
      for (let r = 0; r < n; r++) {
        const first = d.getUint16(fdSelect + 3 + r * 3),
          next = d.getUint16(fdSelect + 3 + (r + 1) * 3);
        if (gid >= first && gid < next) return b[fdSelect + 5 + r * 3]!;
      }
      return 0;
    };
    subrs = (gid) => fds[pick(gid)] ?? [];
  } else {
    const s = privSubrs(top.get(18));
    subrs = () => s;
  }
  const out = { charStrings, gsubrs, subrs };
  cffCache.set(f, out);
  return out;
}

const bias = (n: number) => (n < 1240 ? 107 : n < 33900 ? 1131 : 32768);

function charstring(f: Font, gid: number, p: P) {
  const { charStrings, gsubrs, subrs } = cff(f);
  const local = subrs(gid);
  const st: number[] = [];
  let x = 0,
    y = 0,
    stems = 0,
    open = false,
    width = false,
    calls = 0;
  const move = (dx: number, dy: number) => {
    if (open) p.d.push("Z");
    x += dx;
    y += dy;
    M(p, x, y);
    open = true;
  };
  const line = (dx: number, dy: number) => {
    x += dx;
    y += dy;
    L(p, x, y);
  };
  const curve = (a: number, b: number, c: number, d: number, e: number, g: number) => {
    const x1 = x + a,
      y1 = y + b,
      x2 = x1 + c,
      y2 = y1 + d;
    x = x2 + e;
    y = y2 + g;
    C(p, x1, y1, x2, y2, x, y);
  };
  const run = (cs: Uint8Array, depth: number): boolean => {
    if (depth > 10 || ++calls > 5000) return true;
    for (let i = 0; i < cs.length;) {
      const v = cs[i]!;
      if (v >= 32 || v === 28) {
        const [n, len] =
          v === 28 ? [dv(cs).getInt16(i + 1), 3] : v === 255 ? [dv(cs).getInt32(i + 1) / 65536, 5] : small(cs, i);
        st.push(n);
        i += len;
        continue;
      }
      i++;
      const odd = () => {
        if (!width && st.length % 2) st.shift();
        width = true;
      };
      switch (v) {
        case 1:
        case 3:
        case 18:
        case 23:
          odd();
          stems += st.length >> 1;
          st.length = 0;
          break;
        case 19:
        case 20:
          odd();
          stems += st.length >> 1;
          st.length = 0;
          i += (stems + 7) >> 3;
          break;
        case 21:
          if (!width && st.length > 2) st.shift();
          width = true;
          move(st[0] ?? 0, st[1] ?? 0);
          st.length = 0;
          break;
        case 22:
          if (!width && st.length > 1) st.shift();
          width = true;
          move(st[0] ?? 0, 0);
          st.length = 0;
          break;
        case 4:
          if (!width && st.length > 1) st.shift();
          width = true;
          move(0, st[0] ?? 0);
          st.length = 0;
          break;
        case 5:
          for (let k = 0; k + 1 < st.length; k += 2) line(st[k]!, st[k + 1]!);
          st.length = 0;
          break;
        case 6:
        case 7: {
          let h = v === 6;
          for (const dl of st) {
            if (h) line(dl, 0);
            else line(0, dl);
            h = !h;
          }
          st.length = 0;
          break;
        }
        case 8:
          for (let k = 0; k + 5 < st.length; k += 6)
            curve(st[k]!, st[k + 1]!, st[k + 2]!, st[k + 3]!, st[k + 4]!, st[k + 5]!);
          st.length = 0;
          break;
        case 24: {
          let k = 0;
          for (; k + 5 < st.length - 2; k += 6)
            curve(st[k]!, st[k + 1]!, st[k + 2]!, st[k + 3]!, st[k + 4]!, st[k + 5]!);
          line(st[k] ?? 0, st[k + 1] ?? 0);
          st.length = 0;
          break;
        }
        case 25: {
          let k = 0;
          for (; k + 1 < st.length - 6; k += 2) line(st[k]!, st[k + 1]!);
          curve(st[k] ?? 0, st[k + 1] ?? 0, st[k + 2] ?? 0, st[k + 3] ?? 0, st[k + 4] ?? 0, st[k + 5] ?? 0);
          st.length = 0;
          break;
        }
        case 26:
        case 27: {
          let k = 0,
            d1 = 0;
          if (st.length % 4) d1 = st[k++]!;
          for (; k + 3 < st.length; k += 4) {
            if (v === 26) curve(d1, st[k]!, st[k + 1]!, st[k + 2]!, 0, st[k + 3]!);
            else curve(st[k]!, d1, st[k + 1]!, st[k + 2]!, st[k + 3]!, 0);
            d1 = 0;
          }
          st.length = 0;
          break;
        }
        case 30:
        case 31: {
          let h = v === 31;
          for (let k = 0; k + 3 < st.length; k += 4) {
            const last = k + 4 >= st.length - 1 ? (st[k + 4] ?? 0) : 0;
            if (h) curve(st[k]!, 0, st[k + 1]!, st[k + 2]!, last, st[k + 3]!);
            else curve(0, st[k]!, st[k + 1]!, st[k + 2]!, st[k + 3]!, last);
            h = !h;
          }
          st.length = 0;
          break;
        }
        case 10:
        case 29: {
          const subs = v === 10 ? local : gsubrs;
          const n = (st.pop() ?? 0) + bias(subs.length);
          const s = subs[n];
          if (s && run(s, depth + 1)) return true;
          break;
        }
        case 11:
          return false;
        case 14:
          if (!width && (st.length === 1 || st.length === 5)) st.shift();
          width = true;
          if (open) p.d.push("Z");
          open = false;
          return true;
        case 12: {
          const op = cs[i++]!;
          const s = st.splice(0);
          if (op === 35) {
            curve(s[0]!, s[1]!, s[2]!, s[3]!, s[4]!, s[5]!);
            curve(s[6]!, s[7]!, s[8]!, s[9]!, s[10]!, s[11]!);
          } else if (op === 34) {
            curve(s[0]!, 0, s[1]!, s[2]!, s[3]!, 0);
            curve(s[4]!, 0, s[5]!, -s[2]!, s[6]!, 0);
          } else if (op === 36) {
            curve(s[0]!, s[1]!, s[2]!, s[3]!, s[4]!, 0);
            curve(s[5]!, 0, s[6]!, s[7]!, s[8]!, -(s[1]! + s[3]! + s[7]!));
          } else if (op === 37) {
            const sx = s[0]! + s[2]! + s[4]! + s[6]! + s[8]!,
              sy = s[1]! + s[3]! + s[5]! + s[7]! + s[9]!;
            curve(s[0]!, s[1]!, s[2]!, s[3]!, s[4]!, s[5]!);
            if (Math.abs(sx) > Math.abs(sy)) curve(s[6]!, s[7]!, s[8]!, s[9]!, s[10]!, -sy);
            else curve(s[6]!, s[7]!, s[8]!, s[9]!, -sx, s[10]!);
          }
          break;
        }
        default:
          st.length = 0;
      }
    }
    return false;
  };
  const c = charStrings[gid];
  if (c) run(c, 0);
  if (open) p.d.push("Z");
}

/** The glyph's outline as SVG path data, in font units with y pointing up. */
export function outline(f: Font, gid: number): string {
  const p: P = { d: [] };
  try {
    if (f.flavor === "CFF") charstring(f, gid, p);
    else glyf(f, gid, p);
  } catch {
    // A broken glyph draws as empty, like in a browser.
  }
  return p.d.join("");
}
