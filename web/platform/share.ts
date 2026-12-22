import { deflateSync, inflateSync, strFromU8, strToU8 } from "fflate";

/**
 * Share links carry the state in the URL fragment (#s=…). Fragments never reach a server,
 * so a shared document stays between the two people who have the link.
 */
export const SHARE_LIMIT = 6000;

function b64url(bytes: Uint8Array) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function fromB64url(s: string) {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** settings: the link carries only an app's settings, not its content ("Link mit Einstellungen"). */
export function encodeShare(app: string, state: unknown, settings = false) {
  return b64url(deflateSync(strToU8(JSON.stringify(settings ? { a: app, s: state, k: 1 } : { a: app, s: state })), { level: 9 }));
}

export function decodeShare(code: string): { app: string; state: unknown; settings: boolean } | null {
  // Links we make are far shorter. Anything huge is not ours and could blow up when unpacked.
  if (code.length > SHARE_LIMIT * 4) return null;
  try {
    const o = JSON.parse(strFromU8(inflateSync(fromB64url(code))));
    return o && typeof o.a === "string" ? { app: o.a, state: o.s, settings: o.k === 1 } : null;
  } catch {
    return null;
  }
}

export function shareUrl(app: string, state: unknown, settings = false) {
  const code = encodeShare(app, state, settings);
  if (code.length > SHARE_LIMIT) return null;
  const u = new URL(window.location.href);
  u.hash = `s=${code}`;
  return u.toString();
}

export function readShareHash(app: string) {
  const m = /[#&]s=([\w-]+)/.exec(window.location.hash);
  if (!m) return null;
  const d = decodeShare(m[1]);
  return d && d.app === app ? d : null;
}

export function clearShareHash() {
  history.replaceState(null, "", window.location.pathname + window.location.search);
}
