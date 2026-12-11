// Myers' O(ND) diff ("An O(ND) Difference Algorithm and Its Variations", 1986) over any token list.
import { ToolError } from "../../core/types";

export type Op = { t: "=" | "-" | "+"; v: string };

/** Shortest edit script from a to b. Tokens are compared by their key. */
export function diff(a: string[], b: string[], key: (s: string) => string = (s) => s, maxD = 20_000): Op[] {
  const ka = a.map(key),
    kb = b.map(key);
  // Common head and tail cost nothing and shrink the search.
  let pre = 0;
  while (pre < a.length && pre < b.length && ka[pre] === kb[pre]) pre++;
  let suf = 0;
  while (suf < a.length - pre && suf < b.length - pre && ka[a.length - 1 - suf] === kb[b.length - 1 - suf]) suf++;
  const A = ka.slice(pre, a.length - suf),
    B = kb.slice(pre, b.length - suf);
  const n = A.length,
    m = B.length,
    max = n + m,
    off = max + 1;
  const trace: Int32Array[] = [];
  const v = new Int32Array(2 * max + 3);
  let found = n === 0 && m === 0;
  for (let d = 0; d <= max && !found; d++) {
    if (d > maxD) throw new ToolError("These texts are too different to compare line by line.");
    for (let k = -d; k <= d; k += 2) {
      let x = k === -d || (k !== d && v[off + k - 1]! < v[off + k + 1]!) ? v[off + k + 1]! : v[off + k - 1]! + 1;
      let y = x - k;
      while (x < n && y < m && A[x] === B[y]) {
        x++;
        y++;
      }
      v[off + k] = x;
      if (x >= n && y >= m) {
        found = true;
        break;
      }
    }
    trace.push(v.slice());
  }
  // Walk back through the saved frontiers.
  const mid: Op[] = [];
  let x = n,
    y = m;
  for (let d = trace.length - 1; d > 0; d--) {
    const prev = trace[d - 1]!;
    const k = x - y;
    const down = k === -d || (k !== d && prev[off + k - 1]! < prev[off + k + 1]!);
    const pk = down ? k + 1 : k - 1;
    const px = prev[off + pk]!,
      py = px - pk;
    while (x > px && y > py) {
      mid.push({ t: "=", v: a[pre + --x]! });
      y--;
    }
    if (down) mid.push({ t: "+", v: b[pre + --y]! });
    else mid.push({ t: "-", v: a[pre + --x]! });
  }
  while (x > 0 && y > 0) {
    mid.push({ t: "=", v: a[pre + --x]! });
    y--;
  }
  return [
    ...a.slice(0, pre).map((v): Op => ({ t: "=", v })),
    ...mid.reverse(),
    ...a.slice(a.length - suf).map((v): Op => ({ t: "=", v })),
  ];
}

/** Unified-diff hunks with `ctx` lines of context (ctx < 0: whole text). */
export function unified(ops: Op[], ctx: number): string {
  if (ctx < 0) return ops.map((o) => (o.t === "=" ? "  " : o.t + " ") + o.v).join("\n");
  const out: string[] = [];
  let ai = 1,
    bi = 1;
  const pos = ops.map((o) => {
    const p = { a: ai, b: bi };
    if (o.t !== "+") ai++;
    if (o.t !== "-") bi++;
    return p;
  });
  for (let i = 0; i < ops.length;) {
    if (ops[i]!.t === "=") {
      i++;
      continue;
    }
    const start = Math.max(0, i - ctx);
    let end = i;
    // Extend while the next change is within 2·ctx equal lines.
    for (;;) {
      while (end < ops.length && ops[end]!.t !== "=") end++;
      let j = end;
      while (j < ops.length && ops[j]!.t === "=" && j - end < 2 * ctx + 1) j++;
      if (j < ops.length && ops[j]!.t !== "=" && j - end <= 2 * ctx) end = j;
      else break;
    }
    const stop = Math.min(ops.length, end + ctx);
    const slice = ops.slice(start, stop);
    const aLen = slice.filter((o) => o.t !== "+").length,
      bLen = slice.filter((o) => o.t !== "-").length;
    out.push(
      `@@ -${aLen ? pos[start]!.a : pos[start]!.a - 1},${aLen} +${bLen ? pos[start]!.b : pos[start]!.b - 1},${bLen} @@`,
    );
    for (const o of slice) out.push((o.t === "=" ? " " : o.t) + o.v);
    i = stop;
  }
  return out.join("\n");
}
