/** Line and word diffs, list comparison and unified patches for the compare app. */
export type Opts = { ws?: boolean; caseless?: boolean; empty?: boolean };
export type Part = { t: "=" | "+" | "-"; s: string };
export type Row =
  | { t: "="; a: string; b: string; ai: number; bi: number }
  | { t: "-"; a: string; ai: number; words?: Part[] }
  | { t: "+"; b: string; bi: number; words?: Part[] };

/** LCS over two token arrays with common prefix and suffix trimmed first, so long files with small edits stay fast. */
export function lcs<T>(a: T[], b: T[], eq: (x: T, y: T) => boolean = (x, y) => x === y): ("=" | "+" | "-")[] {
  let pre = 0;
  while (pre < a.length && pre < b.length && eq(a[pre], b[pre])) pre++;
  let suf = 0;
  while (suf < a.length - pre && suf < b.length - pre && eq(a[a.length - 1 - suf], b[b.length - 1 - suf])) suf++;
  const A = a.slice(pre, a.length - suf), B = b.slice(pre, b.length - suf);
  const n = A.length, m = B.length;
  const mid: ("=" | "+" | "-")[] = [];
  if (n * m > 25_000_000) {
    // Too large for the full table: split at entries that occur exactly once on both sides and compare the pieces.
    const marks = anchors(A, B);
    if (!marks.length) for (let k = 0; k < n + m; k++) mid.push(k < n ? "-" : "+");
    let i = 0, j = 0;
    for (const [x, y] of marks.length ? [...marks, [n, m] as const] : []) {
      for (const op of lcs(A.slice(i, x), B.slice(j, y), eq)) mid.push(op);
      if (x < n) mid.push("=");
      i = x + 1;
      j = y + 1;
    }
  } else {
    const w = m + 1;
    const dp = new Uint32Array((n + 1) * w);
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i * w + j] = eq(A[i], B[j]) ? dp[(i + 1) * w + j + 1] + 1 : Math.max(dp[(i + 1) * w + j], dp[i * w + j + 1]);
    let i = 0, j = 0;
    while (i < n && j < m) {
      if (eq(A[i], B[j])) {
        mid.push("=");
        i++;
        j++;
      } else if (dp[(i + 1) * w + j] >= dp[i * w + j + 1]) {
        mid.push("-");
        i++;
      } else {
        mid.push("+");
        j++;
      }
    }
    while (i++ < n) mid.push("-");
    while (j++ < m) mid.push("+");
  }
  return [...Array(pre).fill("="), ...mid, ...Array(suf).fill("=")];
}

/** Longest run, in order, of entries that are unique in both lists. */
function anchors<T>(a: T[], b: T[]): (readonly [number, number])[] {
  const once = (l: T[]) => {
    const m = new Map<T, number>();
    l.forEach((x, i) => m.set(x, m.has(x) ? -1 : i));
    return m;
  };
  const ub = once(b);
  const pairs = [...once(a)].flatMap(([x, i]) => (i >= 0 && (ub.get(x) ?? -1) >= 0 ? [[i, ub.get(x)!] as const] : []));
  const tails: number[] = [], prev: number[] = [];
  pairs.forEach(([, y], k) => {
    let lo = 0, hi = tails.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (pairs[tails[mid]][1] < y) lo = mid + 1; else hi = mid; }
    prev[k] = lo ? tails[lo - 1] : -1;
    tails[lo] = k;
  });
  const out: (readonly [number, number])[] = [];
  for (let k = tails.at(-1) ?? -1; k >= 0; k = prev[k]) out.push(pairs[k]);
  return out.reverse();
}

const norm = (o: Opts) => (s: string) => {
  let x = s;
  if (o.ws) x = x.replace(/\s+/g, " ").trim();
  if (o.caseless) x = x.toLowerCase();
  return x;
};

export function wordDiff(a: string, b: string): { a: Part[]; b: Part[] } {
  const ta = a.match(/\s+|[\p{L}\p{N}_]+|[^\s\p{L}\p{N}_]/gu) ?? [];
  const tb = b.match(/\s+|[\p{L}\p{N}_]+|[^\s\p{L}\p{N}_]/gu) ?? [];
  const ops = lcs(ta, tb);
  const pa: Part[] = [], pb: Part[] = [];
  const push = (list: Part[], t: Part["t"], s: string) => {
    const last = list[list.length - 1];
    if (last && last.t === t) last.s += s;
    else list.push({ t, s });
  };
  let i = 0, j = 0;
  for (const o of ops) {
    if (o === "=") {
      push(pa, "=", ta[i++]);
      push(pb, "=", tb[j++]);
    }
    else if (o === "-") push(pa, "-", ta[i++]);
    else push(pb, "+", tb[j++]);
  }
  return { a: pa, b: pb };
}

export function diffLines(aText: string, bText: string, o: Opts = {}): Row[] {
  const keep = (l: string) => !(o.empty && !l.trim());
  const a = aText.split(/\r?\n/).map((s, i) => ({ s, i })).filter((x) => keep(x.s));
  const b = bText.split(/\r?\n/).map((s, i) => ({ s, i })).filter((x) => keep(x.s));
  const n = norm(o);
  const ops = lcs(a.map((x) => n(x.s)), b.map((x) => n(x.s)));
  const rows: Row[] = [];
  let i = 0, j = 0;
  for (const op of ops) {
    if (op === "=") {
      rows.push({ t: "=", a: a[i].s, b: b[j].s, ai: a[i].i, bi: b[j].i });
      i++;
      j++;
    } else if (op === "-") rows.push({ t: "-", a: a[i].s, ai: a[i++].i });
    else rows.push({ t: "+", b: b[j].s, bi: b[j++].i });
  }
  // Pair removed and added lines in each change block and mark the words that changed.
  for (let k = 0; k < rows.length; ) {
    if (rows[k].t === "=") { k++; continue; }
    const start = k;
    while (k < rows.length && rows[k].t !== "=") k++;
    const dels = rows.slice(start, k).filter((r) => r.t === "-") as Extract<Row, { t: "-" }>[];
    const adds = rows.slice(start, k).filter((r) => r.t === "+") as Extract<Row, { t: "+" }>[];
    for (let p = 0; p < Math.min(dels.length, adds.length); p++) {
      if (dels[p].a.length + adds[p].b.length > 4000) continue;
      const w = wordDiff(dels[p].a, adds[p].b);
      const same = w.a.filter((x) => x.t === "=").reduce((s, x) => s + x.s.length, 0);
      if (same >= Math.max(dels[p].a.length, adds[p].b.length) * 0.3) {
        dels[p].words = w.a;
        adds[p].words = w.b;
      }
    }
    // Show each block as all removals, then all additions.
    rows.splice(start, k - start, ...dels, ...adds);
  }
  return rows;
}

export type Side = { left?: Row; right?: Row };
/** Side by side: equal lines on both sides, changed blocks paired row by row. */
export function sideBySide(rows: Row[]): Side[] {
  const out: Side[] = [];
  for (let k = 0; k < rows.length; ) {
    if (rows[k].t === "=") { out.push({ left: rows[k], right: rows[k] }); k++; continue; }
    const dels: Row[] = [], adds: Row[] = [];
    while (k < rows.length && rows[k].t !== "=") {
      const r = rows[k++];
      (r.t === "-" ? dels : adds).push(r);
    }
    for (let p = 0; p < Math.max(dels.length, adds.length); p++) out.push({ left: dels[p], right: adds[p] });
  }
  return out;
}

/**
 * Unified diff with 3 lines of context, for git apply and patch. It always works on the exact texts:
 * ignored spaces or empty lines would give wrong line numbers, and a missing line break at the end counts.
 */
export function unified(aText: string, bText: string, nameA = "a", nameB = "b", ctx = 3) {
  const cut = (t: string) => (t ? t.match(/[^\n]*\n|[^\n]+$/g)! : []);
  const a = cut(aText), b = cut(bText);
  const ops = lcs(a, b);
  if (!ops.some((o) => o !== "=")) return "";
  const show = (sign: string, l: string) => (l.endsWith("\n") ? `${sign}${l}` : `${sign}${l}\n\\ No newline at end of file\n`);
  // Position in both texts before each step.
  const at: [number, number][] = [];
  let i = 0, j = 0;
  for (const o of ops) { at.push([i, j]); if (o !== "+") i++; if (o !== "-") j++; }
  const groups: [number, number][] = [];
  ops.forEach((o, k) => {
    if (o === "=") return;
    const g = groups[groups.length - 1];
    if (g && k - g[1] <= ctx * 2 + 1) g[1] = k;
    else groups.push([k, k]);
  });
  let out = `--- ${nameA}\n+++ ${nameB}\n`;
  for (const [first, last] of groups) {
    const s = Math.max(0, first - ctx), e = Math.min(ops.length, last + ctx + 1);
    const part = ops.slice(s, e), [as, bs] = at[s];
    const al = part.filter((o) => o !== "+").length, bl = part.filter((o) => o !== "-").length;
    out += `@@ -${al ? as + 1 : as},${al} +${bl ? bs + 1 : bs},${bl} @@\n`;
    for (let k = s; k < e; k++) out += ops[k] === "+" ? show("+", b[at[k][1]]) : show(ops[k] === "-" ? "-" : " ", a[at[k][0]]);
  }
  return out;
}

export type ListResult = { onlyA: string[]; onlyB: string[]; both: string[]; dupA: number; dupB: number };
export function compareLists(aText: string, bText: string, o: { caseless?: boolean; commas?: boolean } = {}): ListResult {
  const split = (t: string) => t.split(o.commas ? /[\n,;]/ : /\n/).map((s) => s.trim()).filter(Boolean);
  const key = (s: string) => (o.caseless ? s.toLowerCase() : s);
  const uniq = (list: string[]) => {
    const m = new Map<string, string>();
    for (const s of list) if (!m.has(key(s))) m.set(key(s), s);
    return m;
  };
  const la = split(aText), lb = split(bText);
  const A = uniq(la), B = uniq(lb);
  return {
    onlyA: [...A].filter(([k]) => !B.has(k)).map(([, v]) => v),
    onlyB: [...B].filter(([k]) => !A.has(k)).map(([, v]) => v),
    both: [...A].filter(([k]) => B.has(k)).map(([, v]) => v),
    dupA: la.length - A.size,
    dupB: lb.length - B.size,
  };
}
