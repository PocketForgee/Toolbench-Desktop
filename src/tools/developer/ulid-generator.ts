import { ToolError, type ToolDef } from "../../core/types";
import { count, randomBytes } from "../_lib/random";

const B32 = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"; // Crockford: no I, L, O, U

/**
 * ULID: 48-bit ms time + 80 random bits, 26 Crockford base-32 characters.
 * Ids made in the same millisecond add 1 to the random part, so a list stays sorted (monotonic).
 */
export function ulids(n: number, now = Date.now()) {
  const rand = randomBytes(10);
  const out: string[] = [];
  for (let k = 0; k < n; k++) {
    if (k > 0)
      for (let i = 9; i >= 0; i--) {
        rand[i] = (rand[i]! + 1) & 255;
        if (rand[i] !== 0) break;
      }
    let t = now,
      time = "";
    for (let i = 0; i < 10; i++) {
      time = B32[t % 32]! + time;
      t = Math.floor(t / 32);
    }
    let r = 0n;
    for (const b of rand) r = (r << 8n) | BigInt(b);
    let tail = "";
    for (let i = 0; i < 16; i++) {
      tail = B32[Number(r & 31n)]! + tail;
      r >>= 5n;
    }
    out.push(time + tail);
  }
  return out;
}

export function ulidTime(id: string) {
  const s = id.trim().toUpperCase();
  if (!/^[0-7][0-9A-HJKMNP-TV-Z]{25}$/.test(s)) throw new ToolError("A ULID is 26 characters of Crockford base 32.");
  let t = 0;
  for (const c of s.slice(0, 10)) t = t * 32 + B32.indexOf(c);
  return t;
}

type Opt = { count: number; lower: boolean; decode: string };

const def: ToolDef<null, string, Opt> = {
  id: "ulid-generator",
  name: "ULID Generator",
  category: "Developer",
  template: "generator",
  keywords: ["ulid", "sortable id", "unique id", "lexicographic", "timestamp id", "crockford"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Sortable unique ids: the time comes first, so ULIDs sort in the order they were made. Paste one to read its time.",
  options: {
    defaults: { count: 1, lower: false, decode: "" },
    fields: [
      { key: "count", label: "How many", type: "slider", min: 1, max: 100, ends: ["1", "100"] },
      { key: "lower", label: "Small letters", type: "toggle" },
      { key: "decode", label: "Read a ULID", type: "text", placeholder: "01JF…", hint: "Shows when it was made" },
    ],
  },
  async run(_, o) {
    if (typeof o.decode === "string" && o.decode.trim()) return new Date(ulidTime(o.decode)).toISOString();
    const ids = ulids(count(o.count));
    return (o.lower === true ? ids.map((s) => s.toLowerCase()) : ids).join("\n");
  },
  examples: [
    {
      name: "one ULID, time now",
      input: null,
      expect: (s) => /^[0-9A-HJKMNP-TV-Z]{26}$/.test(s) && Math.abs(ulidTime(s) - Date.now()) < 5000,
    },
    {
      name: "edge: 100 in one millisecond stay sorted and unique",
      input: null,
      opts: { count: 100 },
      expect: (s) => {
        const ids = s.split("\n");
        return new Set(ids).size === 100 && ids.every((x, i) => i === 0 || x > ids[i - 1]!);
      },
    },
    {
      name: "edge: read the time",
      input: null,
      opts: { decode: "01ARZ3NDEKTSV4RRFFQ69G5FAV" },
      expect: "2016-07-30T23:54:10.259Z",
    },
    { name: "invalid: not a ULID", input: null, opts: { decode: "hello" }, error: "26 characters" },
  ],
};
export default def;
