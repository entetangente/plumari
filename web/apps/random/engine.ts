/**
 * Fair draws that can be checked afterwards.
 *
 * Every draw is a pure function of (input, secret, word). The secret is 128 random bits from the browser.
 * The fingerprint is a SHA-256 over input and secret, so whoever publishes it before the draw can no
 * longer change the list or the secret. The word comes from the participants after that, which means the
 * organiser cannot try secrets until the result fits either.
 */
export type Kind = "draw" | "teams" | "numbers" | "dice";
export type Entry = [name: string, lots: number];
export type DrawInput = {
  kind: Kind;
  items: Entry[];
  /** winners, teams (or people per team), numbers, repetitions of the roll */
  n: number;
  backups: number;
  bySize: boolean;
  min: number;
  max: number;
  unique: boolean;
  dice: string;
};
export type Draw = { id: string; at: number; input: DrawInput; secret: string; word: string; fp: string; result: string[][]; announced: boolean };

/* ---------- SHA-256: small and synchronous, crypto.subtle is missing on plain http ---------- */
const K = new Uint32Array(64);
const H0 = new Uint32Array(8);
{
  let n = 0;
  for (let c = 2; n < 64; c++) {
    let prime = true;
    for (let d = 2; d * d <= c; d++) if (c % d === 0) { prime = false; break; }
    if (!prime) continue;
    if (n < 8) H0[n] = (Math.sqrt(c) % 1) * 2 ** 32;
    K[n++] = (Math.cbrt(c) % 1) * 2 ** 32;
  }
}
const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

export function sha256(text: string): Uint32Array {
  const msg = new TextEncoder().encode(text);
  const data = new Uint8Array(((msg.length + 8) >> 6 << 6) + 64);
  data.set(msg);
  data[msg.length] = 0x80;
  const view = new DataView(data.buffer);
  view.setUint32(data.length - 8, Math.floor(msg.length / 2 ** 29));
  view.setUint32(data.length - 4, msg.length << 3);
  const h = H0.slice();
  const w = new Uint32Array(64);
  for (let off = 0; off < data.length; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(off + i * 4);
    for (let i = 16; i < 64; i++) {
      const a = w[i - 15], b = w[i - 2];
      w[i] = w[i - 16] + (rotr(a, 7) ^ rotr(a, 18) ^ (a >>> 3)) + w[i - 7] + (rotr(b, 17) ^ rotr(b, 19) ^ (b >>> 10));
    }
    let [a, b, c, d, e, f, g, i7] = h;
    for (let i = 0; i < 64; i++) {
      const t1 = (i7 + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
      const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      i7 = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    [a, b, c, d, e, f, g, i7].forEach((v, i) => (h[i] += v));
  }
  return h;
}
export const hex = (h: Uint32Array) => Array.from(h, (x) => x.toString(16).padStart(8, "0")).join("");

/* ---------- random numbers from a key ---------- */
/** SHA-256 in counter mode, without modulo bias. */
export function stream(key: string) {
  let block: Uint32Array = new Uint32Array(0);
  let at = 0, counter = 0;
  const word = () => {
    if (at >= block.length) { block = sha256(`${key}#${counter++}`); at = 0; }
    return block[at++];
  };
  /** 0 … n-1, n up to 2^53 */
  return (n: number) => {
    if (n <= 1) return 0;
    const wide = n > 2 ** 32;
    const range = wide ? 2 ** 53 : 2 ** 32;
    const limit = range - (range % n);
    for (;;) {
      const x = wide ? (word() >>> 11) * 2 ** 32 + word() : word();
      if (x < limit) return x % n;
    }
  };
}

export function newSecret() {
  return hex(crypto.getRandomValues(new Uint32Array(4)));
}

/** 128 bits in groups of four: short enough to post, long enough that nobody can build a second match. */
export function fingerprint(input: DrawInput, secret: string) {
  return hex(sha256(`plumari-draw-1\n${canonical(input)}\n${secret}`)).slice(0, 32).replace(/(.{4})(?!$)/g, "$1 ");
}
export function canonical(i: DrawInput) {
  return JSON.stringify([i.kind, i.items, i.n, i.backups, i.bySize, i.min, i.max, i.unique, i.dice]);
}
/** "Tulpe ", "tulpe" and "TULPE" are the same word for a group chat. */
export const cleanWord = (w: string) => w.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();
/** Fingerprints get copied with other spacing. */
export const sameCode = (a: string, b: string) => a.replace(/[^0-9a-f]/gi, "").toLowerCase() === b.replace(/[^0-9a-f]/gi, "").toLowerCase();

/* ---------- lists ---------- */
/** One entry per line; "Anna x3" or "Anna ×3" has three lots. */
export function parseList(text: string): Entry[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim().replace(/^(?:[-*•]\s+|\d{1,4}[.)]\s+)/, "").trim())
    .filter(Boolean)
    .map((l) => {
      const m = /^(.*\S)\s*(?:\s[x*]|×)\s*(\d{1,4})$/i.exec(l);
      return m && +m[2] > 0 ? [m[1], +m[2]] : [l, 1];
    });
}

export function duplicates(items: Entry[]) {
  const seen = new Set<string>(), twice = new Set<string>();
  for (const [n] of items) (seen.has(n.toLowerCase()) ? twice : seen).add(n.toLowerCase());
  return twice.size;
}

/** Participants from a table: the column that looks like a name, else the first one. */
export function namesFromTable(text: string) {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter((l) => l.trim());
  const d = [";", "\t", ","].find((x) => lines[0]?.includes(x));
  if (!d) return lines.join("\n");
  const cells = (l: string) => {
    const out: string[] = [];
    let cur = "", quoted = false;
    for (let i = 0; i < l.length; i++) {
      if (l[i] === '"') { if (quoted && l[i + 1] === '"') { cur += '"'; i++; } else quoted = !quoted; }
      else if (l[i] === d && !quoted) { out.push(cur); cur = ""; }
      else cur += l[i];
    }
    return [...out, cur].map((c) => c.trim());
  };
  const head = cells(lines[0]);
  const find = (re: RegExp) => head.findIndex((h) => re.test(h));
  const first = find(/^(vorname|first ?name)$/i), last = find(/^(nachname|last ?name|surname)$/i);
  const col = [find(/^(name|full ?name|teilnehmer|teilnehmende|participant|person)$/i), find(/name/i), find(/mail/i)].find((i) => i >= 0);
  const rows = lines.map(cells);
  if (first >= 0 && last >= 0) return rows.slice(1).map((r) => `${r[first] ?? ""} ${r[last] ?? ""}`.trim()).filter(Boolean).join("\n");
  return (col === undefined ? rows.map((r) => r[0]) : rows.slice(1).map((r) => r[col])).filter(Boolean).join("\n");
}

/* ---------- dice ---------- */
export type Dice = { parts: { n: number; sides: number; sign: 1 | -1 }[]; add: number };
/** 2d6+1, 2W6 + 1W8 - 2, d20 */
export function parseDice(s: string): Dice | null {
  const t = s.replace(/\s+/g, "").toLowerCase();
  if (!t || !/^[+-]?(\d*[dw]\d+|\d+)([+-](\d*[dw]\d+|\d+))*$/.test(t)) return null;
  const out: Dice = { parts: [], add: 0 };
  for (const m of t.matchAll(/([+-]?)(?:(\d*)[dw](\d+)|(\d+))/g)) {
    const sign = m[1] === "-" ? -1 : 1;
    if (m[4]) out.add += sign * +m[4];
    else out.parts.push({ n: m[2] ? +m[2] : 1, sides: +m[3], sign });
  }
  const total = out.parts.reduce((a, p) => a + p.n, 0);
  if (!total || total > 200 || out.parts.some((p) => p.sides < 2 || p.sides > 1000)) return null;
  return out;
}
export function diceRange(d: Dice) {
  let lo = d.add, hi = d.add;
  for (const p of d.parts) {
    lo += p.sign > 0 ? p.n : -p.n * p.sides;
    hi += p.sign > 0 ? p.n * p.sides : -p.n;
  }
  return { lo, hi, avg: (lo + hi) / 2 };
}

/* ---------- the draw ---------- */
export type Problem = "empty" | "tooMany" | "range" | "dice" | null;
export function problem(i: DrawInput): Problem {
  if (i.kind === "dice") return parseDice(i.dice) ? null : "dice";
  if (i.kind === "numbers") {
    if (![i.min, i.max].every(Number.isSafeInteger) || i.max < i.min || i.max - i.min >= 2 ** 53) return "range";
    return i.unique && i.n > i.max - i.min + 1 ? "tooMany" : null;
  }
  if (i.items.length < 2) return "empty";
  if (i.kind === "teams") return !i.bySize && i.n > i.items.length ? "tooMany" : null;
  return i.n + i.backups > i.items.length ? "tooMany" : null;
}

export function run(i: DrawInput, secret: string, word: string): string[][] {
  const rnd = stream(`${fingerprint(i, secret)}|${secret}|${cleanWord(word)}`);
  if (i.kind === "dice") {
    const d = parseDice(i.dice);
    return d ? d.parts.map((p) => Array.from({ length: p.n }, () => String(rnd(p.sides) + 1))) : [];
  }
  if (i.kind === "numbers") {
    const span = i.max - i.min + 1;
    if (!i.unique) return [Array.from({ length: i.n }, () => String(i.min + rnd(span)))];
    // Sparse Fisher-Yates, so "6 of 1 to a billion" does not need a list of a billion numbers.
    const moved = new Map<number, number>();
    const out: string[] = [];
    for (let k = 0; k < i.n; k++) {
      const j = k + rnd(span - k);
      out.push(String(i.min + (moved.get(j) ?? j)));
      moved.set(j, moved.get(k) ?? k);
    }
    return [out];
  }
  if (i.kind === "teams") {
    const names = i.items.map((x) => x[0]);
    for (let k = names.length - 1; k > 0; k--) { const j = rnd(k + 1); [names[k], names[j]] = [names[j], names[k]]; }
    const teams = Math.max(1, i.bySize ? Math.ceil(names.length / Math.max(1, i.n)) : i.n);
    const out: string[][] = Array.from({ length: teams }, () => []);
    names.forEach((n, k) => out[k % teams].push(n));
    return out;
  }
  const pool = i.items.map((x) => [...x] as Entry);
  let lots = pool.reduce((a, x) => a + x[1], 0);
  const picked: string[] = [];
  while (picked.length < i.n + i.backups && pool.length) {
    let r = rnd(lots), k = 0;
    while (r >= pool[k][1]) r -= pool[k++][1];
    picked.push(pool[k][0]);
    lots -= pool[k][1];
    pool.splice(k, 1);
  }
  return [picked.slice(0, i.n), picked.slice(i.n)];
}

export function diceSum(i: DrawInput, result: string[][]) {
  const d = parseDice(i.dice);
  return d ? d.parts.reduce((a, p, k) => a + p.sign * (result[k] ?? []).reduce((x, y) => x + +y, 0), d.add) : 0;
}

/** Does the stored result really follow from list, secret and word? */
export function verify(d: Draw) {
  return { fp: sameCode(fingerprint(d.input, d.secret), d.fp), result: JSON.stringify(run(d.input, d.secret, d.word)) === JSON.stringify(d.result) };
}

export function isDraw(x: unknown): x is Draw {
  const d = x as Draw;
  return !!d && typeof d === "object" && typeof d.secret === "string" && typeof d.fp === "string" && typeof d.word === "string" && Array.isArray(d.result) && d.result.every((r) => Array.isArray(r)) && !!d.input && Array.isArray(d.input.items) && Number.isFinite(d.input.n) && d.input.n <= 10000 && d.input.items.length <= 20000 && typeof d.input.dice === "string";
}
