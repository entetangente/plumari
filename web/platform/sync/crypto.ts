import { deflateSync, inflateSync, strFromU8, strToU8 } from "fflate";

/**
 * One key is the whole account. From 128 random bits the browser derives (HKDF-SHA-256)
 *   id    which record on the server
 *   auth  proof that this browser may read and write it (the server keeps only a hash)
 *   enc   AES-256-GCM key, never leaves the device
 * The server can therefore store the record but not read it, and neither can we.
 */
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"; // Crockford base32: no I, L, O, U
const KEY_BYTES = 16;
const PAD = 4096;
type Bytes = Uint8Array<ArrayBuffer>;

const sha = async (b: Bytes) => new Uint8Array(await crypto.subtle.digest("SHA-256", b));
const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
const b64url = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** 128 bits + 12 bits checksum = 28 characters in groups of four. */
async function encodeKey(raw: Bytes) {
  const sum = await sha(raw);
  let n = 0n;
  for (const b of raw) n = (n << 8n) | BigInt(b);
  n = (n << 12n) | BigInt((sum[0] << 4) | (sum[1] >> 4));
  let s = "";
  for (let i = 0; i < 28; i++) {
    s = ALPHABET[Number(n & 31n)] + s;
    n >>= 5n;
  }
  return s.match(/.{4}/g)!.join("-");
}

export const createKey = () => encodeKey(crypto.getRandomValues(new Uint8Array(KEY_BYTES)));

/** Forgiving about case, spaces and look-alike letters. null = typo or not a key. */
export async function parseKey(text: string): Promise<{ key: string; raw: Bytes } | null> {
  const s = text.toUpperCase().replace(/[\s-]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1");
  if (s.length !== 28) return null;
  let n = 0n;
  for (const c of s) {
    const i = ALPHABET.indexOf(c);
    if (i < 0) return null;
    n = (n << 5n) | BigInt(i);
  }
  n >>= 12n;
  const raw = new Uint8Array(KEY_BYTES);
  for (let i = KEY_BYTES - 1; i >= 0; i--) {
    raw[i] = Number(n & 255n);
    n >>= 8n;
  }
  const key = await encodeKey(raw);
  return key.replace(/-/g, "") === s ? { key, raw } : null;
}

export type Access = { id: string; auth: string; enc: CryptoKey };

export async function derive(raw: Bytes): Promise<Access> {
  const base = await crypto.subtle.importKey("raw", raw, "HKDF", false, ["deriveBits", "deriveKey"]);
  const p = (info: string) => ({ name: "HKDF", hash: "SHA-256", salt: strToU8("plumari/sync/v1") as Bytes, info: strToU8(info) as Bytes });
  const [id, auth, enc] = await Promise.all([
    crypto.subtle.deriveBits(p("id"), base, 128),
    crypto.subtle.deriveBits(p("auth"), base, 256),
    crypto.subtle.deriveKey(p("enc"), base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]),
  ]);
  return { id: hex(new Uint8Array(id)), auth: b64url(new Uint8Array(auth)), enc };
}

/* Record: 1 byte version, 12 bytes nonce, AES-GCM of (4 bytes length, deflated JSON, zeros).
 * Padding to 4 KB steps keeps the size from telling how much someone has set up. */
const RECORD = 1;
const aad = (id: string) => strToU8(`plumari-sync/${RECORD}/${id}`) as Bytes;

export async function seal(a: Access, value: unknown): Promise<Bytes> {
  const body = deflateSync(strToU8(JSON.stringify(value)), { level: 9 });
  const plain = new Uint8Array(Math.ceil((body.length + 4) / PAD) * PAD);
  new DataView(plain.buffer).setUint32(0, body.length);
  plain.set(body, 4);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: aad(a.id) }, a.enc, plain));
  const out = new Uint8Array(13 + ct.length);
  out[0] = RECORD;
  out.set(iv, 1);
  out.set(ct, 13);
  return out;
}

export class NewerFormat extends Error {}

export async function unseal(a: Access, rec: Bytes): Promise<unknown> {
  if (rec[0] !== RECORD) throw new NewerFormat();
  const plain = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: rec.slice(1, 13), additionalData: aad(a.id) }, a.enc, rec.slice(13)));
  const len = new DataView(plain.buffer).getUint32(0);
  return JSON.parse(strFromU8(inflateSync(plain.subarray(4, 4 + len))));
}
