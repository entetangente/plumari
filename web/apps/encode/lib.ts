/** Encoders and decoders for the encode app. Every function is pure and throws on invalid input. */
export type Codec = "base64" | "url" | "html" | "hex" | "unicode";

const bytesToBin = (b: Uint8Array) => {
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return s;
};
export const b64FromBytes = (b: Uint8Array, urlSafe = false) => {
  const s = btoa(bytesToBin(b));
  return urlSafe ? s.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") : s;
};
export function b64ToBytes(s: string) {
  const clean = s.replace(/^data:[^,]*,/, "").replace(/\s/g, "").replace(/-/g, "+").replace(/_/g, "/");
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(clean)) throw new Error("base64");
  const bin = atob(clean + "===".slice((clean.length + 3) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}
const utf8 = new TextEncoder();
const strict = new TextDecoder("utf-8", { fatal: true });

const HTML: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

export function encode(c: Codec, s: string, o: { urlSafe?: boolean; all?: boolean } = {}) {
  switch (c) {
    case "base64": return b64FromBytes(utf8.encode(s), o.urlSafe);
    // A plus means a space when decoded, so outside of whole addresses it has to be escaped.
    case "url": return o.all ? encodeURIComponent(s) : s.includes("://") ? encodeURI(s) : encodeURI(s).replace(/\+/g, "%2B");
    case "html": {
      const base = s.replace(/[&<>"']/g, (ch) => HTML[ch]);
      return o.all ? [...base].map((ch) => (ch.codePointAt(0)! > 126 ? `&#${ch.codePointAt(0)};` : ch)).join("") : base;
    }
    case "hex": return [...utf8.encode(s)].map((b) => b.toString(16).padStart(2, "0")).join(" ");
    case "unicode": return [...s].map((ch) => { const n = ch.codePointAt(0)!; return n < 128 && !o.all ? ch : n > 0xffff ? `\\u{${n.toString(16)}}` : `\\u${n.toString(16).padStart(4, "0")}`; }).join("");
  }
}

export function decode(c: Codec, s: string): string {
  switch (c) {
    case "base64": return strict.decode(b64ToBytes(s));
    case "url": {
      // In a whole address a plus only means a space after the question mark.
      const q = s.includes("://") ? (s.indexOf("?") + 1 || s.length) : 0;
      return decodeURIComponent(s.slice(0, q) + s.slice(q).replace(/\+/g, " "));
    }
    case "html": {
      const d = new DOMParser().parseFromString(`<!doctype html><body>${s.replace(/</g, "&lt;")}`, "text/html");
      return d.body.textContent ?? "";
    }
    case "hex": {
      const clean = s.replace(/0x|\\x|[\s:;,.-]/gi, "");
      if (clean.length % 2 || /[^0-9a-f]/i.test(clean)) throw new Error("hex");
      return strict.decode(Uint8Array.from(clean.match(/../g) ?? [], (h) => parseInt(h, 16)));
    }
    case "unicode": return s.replace(/\\u\{([0-9a-f]+)\}|\\u([0-9a-f]{4})|\\x([0-9a-f]{2})/gi, (_, a, b, x) => String.fromCodePoint(parseInt(a ?? b ?? x, 16)));
  }
}

/** Peel off layers one by one (URL, Base64, hex, HTML, JWT parts) until nothing changes. */
export function unwrap(input: string, max = 6): { codec: Codec | "jwt" | "json"; out: string }[] {
  const steps: { codec: Codec | "jwt" | "json"; out: string }[] = [];
  let cur = input.trim();
  for (let i = 0; i < max; i++) {
    let next: { codec: Codec | "jwt" | "json"; out: string } | null = null;
    if (/^eyJ[\w-]+\.[\w-]+\.[\w-]*$/.test(cur)) {
      try {
        const [h, p] = cur.split(".");
        next = { codec: "jwt", out: JSON.stringify({ header: JSON.parse(decode("base64", h)), payload: JSON.parse(decode("base64", p)) }, null, 2) };
      } catch {}
    } else if (/%[0-9a-f]{2}/i.test(cur)) {
      try { next = { codec: "url", out: decode("url", cur) }; } catch {}
    } else if (/&(#\d+|#x[0-9a-f]+|[a-z]+);/i.test(cur)) {
      try { next = { codec: "html", out: decode("html", cur) }; } catch {}
    } else if (/\\u[0-9a-f]{4}|\\u\{/i.test(cur)) {
      try { next = { codec: "unicode", out: decode("unicode", cur) }; } catch {}
    } else if (/^(?:[0-9a-f]{2}[\s:]?){4,}$/i.test(cur)) {
      try { next = { codec: "hex", out: decode("hex", cur) }; } catch {}
    } else if (cur.length >= 8 && /^[A-Za-z0-9+/_-]+={0,2}$/.test(cur.replace(/\s/g, ""))) {
      try {
        const out = decode("base64", cur);
        if (/^[\s\S]*$/.test(out) && !/[\x00-\x08\x0e-\x1f]/.test(out)) next = { codec: "base64", out };
      } catch {}
    }
    if (!next || next.out === cur) break;
    steps.push(next);
    cur = next.out.trim();
  }
  if (steps.length && /^[[{]/.test(cur)) {
    try {
      const pretty = JSON.stringify(JSON.parse(cur), null, 2);
      if (pretty !== cur) steps.push({ codec: "json", out: pretty });
    } catch {}
  }
  return steps;
}

export type Alg = "SHA-1" | "SHA-256" | "SHA-384" | "SHA-512";
export async function hash(alg: Alg, data: Uint8Array | Blob) {
  const buf = data instanceof Blob ? await data.arrayBuffer() : data;
  const d = new Uint8Array(await crypto.subtle.digest(alg, buf as BufferSource));
  return { hex: [...d].map((b) => b.toString(16).padStart(2, "0")).join(""), b64: b64FromBytes(d) };
}
