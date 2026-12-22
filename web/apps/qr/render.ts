import QRCode from "qrcode";
import { HEX } from "@/platform/conform";

/**
 * Own SVG renderer on top of the qrcode matrix, so modules can be square, rounded or dots
 * and the three finder patterns stay solid and scannable.
 */
export type Style = "square" | "rounded" | "dots";
export type Look = { fg: string; bg: string; transparent: boolean; style: Style; ec: "L" | "M" | "Q" | "H"; margin: number; logo?: string };

/** Colours and logo end up inside markup, so only exact shapes get through. */
export const LOGO = /^data:image\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]+$/i;
const colour = (c: string, fallback: string) => (HEX.test(c) ? c : fallback);

/** A QR code holds about 2950 bytes at most, less with stronger error correction. */
export class TooLongError extends Error {}

export function qrSvg(data: string, l: Look) {
  const look = { ...l, fg: colour(l.fg, "#000000"), bg: colour(l.bg, "#FFFFFF"), logo: l.logo && LOGO.test(l.logo) ? l.logo : undefined };
  const ec = look.logo ? "H" : look.ec;
  let qr: ReturnType<typeof QRCode.create>;
  try {
    qr = QRCode.create(data, { errorCorrectionLevel: ec });
    // In the smallest codes a logo covers too large a share, so give it a bit more room.
    if (look.logo && qr.version < 4) qr = QRCode.create(data, { errorCorrectionLevel: ec, version: 4 });
  } catch {
    throw new TooLongError();
  }
  const n = qr.modules.size;
  const m = look.margin;
  const total = n + m * 2;
  const isFinder = (r: number, c: number) => (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7);
  const logoBox = look.logo ? Math.ceil(n * 0.22) | 1 : 0;
  const lo = Math.floor((n - logoBox) / 2);
  const inLogo = (r: number, c: number) => logoBox > 0 && r >= lo - 1 && r < lo + logoBox + 1 && c >= lo - 1 && c < lo + logoBox + 1;
  const align = alignment(qr.version, n);
  // Scanners orient themselves by the small alignment squares, so those stay solid in every style.
  const isAlign = (r: number, c: number) => align.some((y) => Math.abs(r - y) <= 2 && align.some((x) => Math.abs(c - x) <= 2 && !isFinder(y, x)));
  const dark = (r: number, c: number) => r >= 0 && c >= 0 && r < n && c < n && !!qr.modules.get(r, c) && !isFinder(r, c) && !inLogo(r, c);
  const parts: string[] = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (!dark(r, c)) continue;
      const x = c + m;
      const y = r + m;
      if (look.style === "square" || isAlign(r, c)) parts.push(`M${x} ${y}h1v1h-1z`);
      else if (look.style === "dots") parts.push(`M${x + 0.03} ${y + 0.5}a.47 .47 0 1 0 .94 0a.47 .47 0 1 0-.94 0z`);
      else {
        // Neighbouring modules flow into each other; only free corners are round.
        const [u, d, l, e] = [dark(r - 1, c), dark(r + 1, c), dark(r, c - 1), dark(r, c + 1)];
        const q = 0.42;
        const [tl, tr, br, bl] = [!u && !l, !u && !e, !d && !e, !d && !l].map((free) => (free ? q : 0));
        const arc = (k: number, dx: number, dy: number) => (k ? `a${k} ${k} 0 0 1 ${dx * k} ${dy * k}` : "");
        parts.push(`M${x + tl} ${y}H${x + 1 - tr}${arc(tr, 1, 1)}V${y + 1 - br}${arc(br, -1, 1)}H${x + bl}${arc(bl, -1, -1)}V${y + tl}${arc(tl, 1, -1)}z`);
      }
    }
  }
  const body = `<path d="${parts.join("")}"/>`;
  const finder = (x: number, y: number) => {
    const rx = look.style === "square" ? 0 : 1.2;
    const rx2 = look.style === "square" ? 0 : 0.7;
    return `<path fill-rule="evenodd" d="${roundRect(x, y, 7, 7, rx)}${roundRect(x + 1, y + 1, 5, 5, Math.max(0, rx - 0.6))}"/><rect x="${x + 2}" y="${y + 2}" width="3" height="3" rx="${rx2}"/>`;
  };
  const finders = finder(m, m) + finder(m + n - 7, m) + finder(m, m + n - 7);
  const bg = look.transparent ? "" : `<rect width="${total}" height="${total}" fill="${look.bg}"/>`;
  const logo = look.logo
    ? `<rect x="${lo + m - 0.5}" y="${lo + m - 0.5}" width="${logoBox + 1}" height="${logoBox + 1}" rx="1" fill="${look.transparent ? "#fff" : look.bg}"/><image href="${look.logo}" x="${lo + m}" y="${lo + m}" width="${logoBox}" height="${logoBox}" preserveAspectRatio="xMidYMid meet"/>`
    : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" shape-rendering="${look.style === "square" ? "crispEdges" : "geometricPrecision"}">${bg}<g fill="${look.fg}">${body}${finders}</g>${logo}</svg>`;
}

/** Centre rows/columns of the alignment patterns (ISO 18004, annex E). */
function alignment(version: number, n: number) {
  if (version < 2) return [];
  const count = Math.floor(version / 7) + 2;
  const step = version === 32 ? 26 : Math.ceil((n - 13) / (2 * count - 2)) * 2;
  return [6, ...Array.from({ length: count - 1 }, (_, i) => n - 7 - i * step)];
}

function roundRect(x: number, y: number, w: number, h: number, r: number) {
  if (!r) return `M${x} ${y}h${w}v${h}h${-w}z`;
  return `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${-(w - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${-r}v${-(h - 2 * r)}a${r} ${r} 0 0 1 ${r} ${-r}z`;
}

export async function svgToPng(svg: string, size: number): Promise<Blob> {
  const img = new Image();
  img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  await img.decode();
  const c = document.createElement("canvas");
  c.width = c.height = size;
  c.getContext("2d")!.drawImage(img, 0, 0, size, size);
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("png"))), "image/png"));
}

/* ---------- payloads ---------- */
const esc = (v: string) => v.replace(/([\\;,:"])/g, "\\$1");
const vEsc = (v: string) => v.replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/([;,])/g, "\\$1");

const line = (v: string) => v.trim().replace(/[\r\n]+/g, " ");

export type Contact = { first: string; last: string; org: string; phone: string; email: string; url: string };
export const wifiPayload = (w: { ssid: string; pass: string; sec: string; hidden: boolean }) =>
  w.ssid ? `WIFI:T:${w.sec};S:${esc(w.ssid)};P:${w.sec === "nopass" ? "" : esc(w.pass)};${w.hidden ? "H:true;" : ""};` : "";
export const vcard = (c: Contact) =>
  c.first || c.last || c.org
    ? ["BEGIN:VCARD", "VERSION:3.0", `N:${vEsc(c.last)};${vEsc(c.first)};;;`, `FN:${vEsc([c.first, c.last].filter(Boolean).join(" ") || c.org)}`, c.org && `ORG:${vEsc(c.org)}`, c.phone && `TEL:${line(c.phone)}`, c.email && `EMAIL:${line(c.email)}`, c.url && `URL:${line(c.url)}`, "END:VCARD"].filter(Boolean).join("\r\n")
    : "";
export const mailto = (e: { to: string; subject: string; body: string }) => {
  if (!e.to) return "";
  const q = new URLSearchParams();
  if (e.subject) q.set("subject", e.subject);
  if (e.body) q.set("body", e.body);
  const qs = q.toString().replace(/\+/g, "%20");
  return `mailto:${e.to.trim()}${qs ? `?${qs}` : ""}`;
};
export const smsto = (x: { phone: string; body: string }) => (x.phone ? `SMSTO:${x.phone.replace(/[^\d+*#]/g, "")}:${x.body}` : "");
