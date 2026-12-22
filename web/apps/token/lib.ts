/** Token app logic: read a JWT, check its signature with a key that stays on the device, and sign new ones. */
const enc = new TextEncoder();
export const b64u = (b: Uint8Array) => {
  let s = "";
  b.forEach((x) => (s += String.fromCharCode(x)));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
export const unb64u = (s: string) => {
  const c = s.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(c + "===".slice((c.length + 3) % 4));
  return Uint8Array.from(bin, (x) => x.charCodeAt(0));
};
const json = (s: string) => JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(unb64u(s)));

export type Parsed = { header: Record<string, unknown>; payload: Record<string, unknown>; sig: string; signingInput: string; error?: undefined } | { error: "parts" | "base64" };
export function parse(token: string): Parsed {
  const t = token.trim().replace(/^Bearer\s+/i, "");
  const parts = t.split(".");
  if (parts.length !== 3) return { error: "parts" };
  try {
    return { header: json(parts[0]), payload: json(parts[1]), sig: parts[2], signingInput: `${parts[0]}.${parts[1]}` };
  } catch {
    return { error: "base64" };
  }
}

export type Claim = { key: string; value: unknown; time?: Date };
const TIME = ["exp", "iat", "nbf", "auth_time", "updated_at"];
export const claims = (p: Record<string, unknown>): Claim[] => Object.entries(p).map(([key, value]) => ({ key, value, time: TIME.includes(key) && typeof value === "number" ? new Date(value * 1000) : undefined }));
export function status(p: Record<string, unknown>, now = Date.now()): "expired" | "notYet" | "valid" | "noExp" {
  if (typeof p.nbf === "number" && p.nbf * 1000 > now) return "notYet";
  if (typeof p.exp !== "number") return "noExp";
  return p.exp * 1000 < now ? "expired" : "valid";
}

export type Alg = "HS256" | "HS384" | "HS512" | "RS256" | "RS384" | "RS512" | "PS256" | "ES256" | "ES384";
export const ALGS: Alg[] = ["HS256", "HS384", "HS512", "RS256", "RS384", "RS512", "PS256", "ES256", "ES384"];
const hash = (a: Alg) => `SHA-${a.slice(2)}`;
function params(a: Alg) {
  if (a.startsWith("HS")) return { import: { name: "HMAC", hash: hash(a) }, sign: { name: "HMAC" } };
  if (a.startsWith("RS")) return { import: { name: "RSASSA-PKCS1-v1_5", hash: hash(a) }, sign: { name: "RSASSA-PKCS1-v1_5" } };
  if (a.startsWith("PS")) return { import: { name: "RSA-PSS", hash: hash(a) }, sign: { name: "RSA-PSS", saltLength: +a.slice(2) / 8 } };
  return { import: { name: "ECDSA", namedCurve: a === "ES256" ? "P-256" : "P-384" }, sign: { name: "ECDSA", hash: hash(a) } };
}
const pem = (s: string) => Uint8Array.from(atob(s.replace(/-----[^-]+-----/g, "").replace(/\s/g, "")), (c) => c.charCodeAt(0));

/** A key is a shared secret (HS), a PEM key or a JWK. Public keys verify, private keys sign. */
async function importKey(a: Alg, key: string, use: "sign" | "verify", secretB64 = false) {
  const p = params(a);
  const k = key.trim();
  if (a.startsWith("HS")) return crypto.subtle.importKey("raw", (secretB64 ? unb64u(k) : enc.encode(k)) as BufferSource, p.import, false, [use]);
  if (k.startsWith("{")) return crypto.subtle.importKey("jwk", JSON.parse(k), p.import, false, [use]);
  const fmt = /PRIVATE KEY/.test(k) ? "pkcs8" : "spki";
  return crypto.subtle.importKey(fmt, pem(k) as BufferSource, p.import, false, [use]);
}

export async function verify(token: string, key: string, secretB64 = false): Promise<"ok" | "bad" | "alg" | "key"> {
  const t = parse(token);
  if (t.error) return "bad";
  const a = t.header.alg as Alg;
  if (!ALGS.includes(a)) return "alg";
  let k: CryptoKey;
  try {
    k = await importKey(a, key, "verify", secretB64);
  } catch {
    return "key";
  }
  try {
    return (await crypto.subtle.verify(params(a).sign, k, unb64u(t.sig) as BufferSource, enc.encode(t.signingInput))) ? "ok" : "bad";
  } catch {
    // The signature is not even valid Base64.
    return "bad";
  }
}

export async function sign(alg: Alg, payload: Record<string, unknown>, key: string, secretB64 = false, extraHeader: Record<string, unknown> = {}) {
  const header = { alg, typ: "JWT", ...extraHeader };
  const input = `${b64u(enc.encode(JSON.stringify(header)))}.${b64u(enc.encode(JSON.stringify(payload)))}`;
  const k = await importKey(alg, key, "sign", secretB64);
  const sig = new Uint8Array(await crypto.subtle.sign(params(alg).sign, k, enc.encode(input)));
  return `${input}.${b64u(sig)}`;
}

/** Make a fresh key pair or secret to try things out. Private parts never leave this tab. */
export async function newKey(alg: Alg): Promise<{ priv: string; pub: string }> {
  if (alg.startsWith("HS")) return { priv: b64u(crypto.getRandomValues(new Uint8Array(+alg.slice(2) / 8))), pub: "" };
  const gen = alg.startsWith("ES") ? { name: "ECDSA", namedCurve: alg === "ES256" ? "P-256" : "P-384" } : { name: alg.startsWith("PS") ? "RSA-PSS" : "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: hash(alg) };
  const pair = (await crypto.subtle.generateKey(gen, true, ["sign", "verify"])) as CryptoKeyPair;
  const wrap = (b: ArrayBuffer, label: string) => `-----BEGIN ${label}-----\n${btoa(String.fromCharCode(...new Uint8Array(b))).match(/.{1,64}/g)!.join("\n")}\n-----END ${label}-----`;
  return { priv: wrap(await crypto.subtle.exportKey("pkcs8", pair.privateKey), "PRIVATE KEY"), pub: wrap(await crypto.subtle.exportKey("spki", pair.publicKey), "PUBLIC KEY") };
}
