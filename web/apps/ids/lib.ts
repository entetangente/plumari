/** IDs app logic: UUID v4 and v7, ULID, Nano ID, and reading what an ID says about itself. */
export type Kind = "v4" | "v7" | "ulid" | "nano";
const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
const dash = (h: string) => `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;

/** v7 with a counter in rand_a, so IDs made in the same millisecond still sort in order (RFC 9562, method 1). */
let lastMs = 0, counter = 0;
export function uuid7(now = Date.now()) {
  const b = crypto.getRandomValues(new Uint8Array(16));
  if (now <= lastMs) {
    now = lastMs;
    counter++;
    if (counter > 0xfff) {
      lastMs = now = lastMs + 1;
      counter = 0;
    }
  } else {
    lastMs = now;
    counter = b[6] & 0x07; // random start, leaves room to count up
  }
  for (let i = 0; i < 6; i++) b[i] = Math.floor(now / 2 ** (8 * (5 - i))) & 0xff;
  b[6] = 0x70 | ((counter >> 8) & 0x0f);
  b[7] = counter & 0xff;
  b[8] = (b[8] & 0x3f) | 0x80;
  return dash(hex(b));
}

const CROCKFORD = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
export function ulid(now = Date.now()) {
  let t = "", n = now;
  for (let i = 0; i < 10; i++) {
    t = CROCKFORD[n % 32] + t;
    n = Math.floor(n / 32);
  }
  const r = crypto.getRandomValues(new Uint8Array(16));
  return t + Array.from(r, (x) => CROCKFORD[x & 31]).join("");
}

export const ALPHABETS = { url: "useandom-26T198340PX75pxJACKVERYMINDBUSHWOLF_GQZbfghjklqvwyzrict", alnum: "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz", lower: "0123456789abcdefghijklmnopqrstuvwxyz", nolook: "23456789abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ", hex: "0123456789abcdef", digits: "0123456789" };
export function nano(size: number, alphabet: string) {
  const a = alphabet.length ? alphabet : ALPHABETS.url;
  const mask = (2 << Math.floor(Math.log2(a.length - 1 || 1))) - 1;
  let out = "";
  while (out.length < size) for (const x of crypto.getRandomValues(new Uint8Array(size * 2))) if ((x & mask) < a.length && out.length < size) out += a[x & mask];
  return out;
}
/** Expected IDs until a 1 % chance of any duplicate (birthday bound). */
export const safeCount = (bits: number) => Math.sqrt(2 * 2 ** bits * 0.01005);

export type Fmt = { upper: boolean; hyphens: boolean; wrap: "none" | "braces" | "quotes" | "urn" };
export function format(id: string, kind: Kind, f: Fmt) {
  let x = id;
  if (kind === "v4" || kind === "v7") {
    if (!f.hyphens) x = x.replace(/-/g, "");
    if (f.upper) x = x.toUpperCase();
    if (f.wrap === "braces") x = `{${x}}`;
    if (f.wrap === "urn") x = `urn:uuid:${x}`;
  }
  if (f.wrap === "quotes") x = `"${x}"`;
  return x;
}

export type Info = { input: string; kind: string; valid: boolean; version?: number; variant?: string; time?: Date; note?: "nil" | "max"; future?: boolean };
/** A time more than a day ahead means a wrong clock or not really a time-based ID. */
export function inspect(raw: string): Info {
  const r = read(raw);
  return r.time ? { ...r, future: r.time.getTime() > Date.now() + 864e5 } : r;
}
function read(raw: string): Info {
  const input = raw.trim().replace(/^urn:uuid:/i, "").replace(/^\{|\}$/g, "").replace(/^"|"$/g, "");
  const compact = input.replace(/-/g, "");
  if (/^[0-9a-f]{32}$/i.test(compact)) {
    const h = compact.toLowerCase();
    if (/^0+$/.test(h)) return { input, kind: "UUID", valid: true, note: "nil" };
    if (/^f+$/.test(h)) return { input, kind: "UUID", valid: true, note: "max" };
    const version = parseInt(h[12], 16);
    const v = parseInt(h[16], 16);
    const variant = v < 8 ? "NCS" : v < 12 ? "RFC 9562" : v < 14 ? "Microsoft" : "future";
    let time: Date | undefined;
    if (version === 7) time = new Date(parseInt(h.slice(0, 12), 16));
    if (version === 1 || version === 6) {
      const ts = version === 1 ? BigInt("0x" + h.slice(13, 16) + h.slice(8, 12) + h.slice(0, 8)) : BigInt("0x" + h.slice(0, 12) + h.slice(13, 16));
      time = new Date(Number((ts - 122192928000000000n) / 10000n));
    }
    return { input, kind: `UUID v${version}`, valid: version >= 1 && version <= 8 && variant === "RFC 9562", version, variant, time };
  }
  if (/^[0-7][0-9A-HJKMNP-TV-Z]{25}$/i.test(input)) {
    let t = 0;
    for (const c of input.slice(0, 10).toUpperCase()) t = t * 32 + CROCKFORD.indexOf(c);
    return { input, kind: "ULID", valid: true, time: new Date(t) };
  }
  if (/^[0-9a-f]{24}$/i.test(input)) return { input, kind: "MongoDB ObjectId", valid: true, time: new Date(parseInt(input.slice(0, 8), 16) * 1000) };
  if (/^\d{15,20}$/.test(input)) {
    // Snowflake (Twitter/Discord style): 41 bit milliseconds since an epoch.
    const ms = Number(BigInt(input) >> 22n);
    const d = new Date(ms + 1420070400000), t = new Date(ms + 1288834974657);
    return { input, kind: "Snowflake", valid: true, time: Math.abs(d.getTime() - Date.now()) < Math.abs(t.getTime() - Date.now()) ? d : t };
  }
  return { input, kind: "?", valid: false };
}
