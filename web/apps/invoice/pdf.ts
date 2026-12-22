import type { Invoice } from "./parse";
import { dayText, priceText, profileName, readTerms, unitName } from "./parse";
import type { S } from "./strings";

/** A4 reading copy of an invoice, drawn with pdf-lib and the standard fonts. */
export async function readablePdf(v: Invoice, s: (typeof S)["de"], lang: "en" | "de", fromPdf: boolean) {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const doc = await PDFDocument.create();
  doc.setTitle(`${s.types[v.type] ?? s.types["380"]} ${v.number}`);
  const f = await doc.embedFont(StandardFonts.Helvetica);
  const b = await doc.embedFont(StandardFonts.HelveticaBold);
  const known = new Set(f.getCharacterSet());
  // The built-in fonts only hold Western letters: "Yıldırım" is written "Yildirim" instead of "Y?ld?r?m".
  const PLAIN: Record<string, string> = { ı: "i", ł: "l", Ł: "L", đ: "d", Đ: "D", ħ: "h", ŋ: "n", ə: "e", "‑": "-", "‐": "-", "→": "->" };
  const has = (t: string) => [...t].every((c) => known.has(c.codePointAt(0)!));
  const safe = (t: string) =>
    [...t.normalize("NFC").replace(/[\u2000-\u200a\u202f\u00a0\t]/g, " ").replace(/[\u00ad\u200b\ufeff\r]/g, "").replace(/−/g, "-")]
      .map((c) => {
        if (c === "\n" || has(c)) return c;
        const base = PLAIN[c] ?? c.normalize("NFD").replace(/\p{M}/gu, "");
        return base && has(base) ? base : "?";
      })
      .join("");
  const ink = rgb(0.09, 0.08, 0.17);
  const grey = rgb(0.38, 0.37, 0.47);
  const line = rgb(0.85, 0.84, 0.9);
  const L = 50;
  const R = 545;
  let page = doc.addPage([595.28, 841.89]);
  let y = 790;
  const need = (h: number) => {
    if (y - h > 60) return;
    page = doc.addPage([595.28, 841.89]);
    y = 790;
  };
  const wrap = (t: string, w: number, size: number, font = f) =>
    safe(t).split("\n").flatMap((p) => {
      const rows: string[] = [];
      let row = "";
      // A word wider than the column (links, long numbers) is cut into pieces.
      const words = p.split(" ").flatMap((word) => {
        const cut: string[] = [];
        while (font.widthOfTextAtSize(word, size) > w) {
          let n = word.length;
          while (n > 1 && font.widthOfTextAtSize(word.slice(0, n), size) > w) n--;
          cut.push(word.slice(0, n));
          word = word.slice(n);
        }
        return [...cut, word];
      });
      for (const word of words) {
        if (row && font.widthOfTextAtSize(`${row} ${word}`, size) > w) {
          rows.push(row);
          row = word;
        } else row = row ? `${row} ${word}` : word;
      }
      return [...rows, row];
    });
  const put = (t: string, x: number, o: { size?: number; bold?: boolean; right?: boolean; color?: typeof ink; at?: number } = {}) => {
    const font = o.bold ? b : f;
    const size = o.size ?? 10;
    const str = safe(t);
    page.drawText(str, { x: o.right ? x - font.widthOfTextAtSize(str, size) : x, y: o.at ?? y, size, font, color: o.color ?? ink });
  };
  const rule = () => page.drawLine({ start: { x: L, y }, end: { x: R, y }, thickness: 0.7, color: line });
  const money = (n: number) => {
    if (!Number.isFinite(n)) return "–";
    // An unknown currency code must not stop the export.
    if (!/^[A-Z]{3}$/.test(v.currency)) return `${new Intl.NumberFormat(lang, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n)} ${v.currency}`;
    return new Intl.NumberFormat(lang, { style: "currency", currency: v.currency }).format(n);
  };
  const num = (n: number) => new Intl.NumberFormat(lang, { maximumFractionDigits: 4 }).format(n);
  const day = (d: string) => dayText(d, lang);

  put(`${s.types[v.type] ?? s.types["380"]} ${v.number}`, L, { size: 18, bold: true });
  y -= 16;
  put(profileName(v, fromPdf), L, { size: 9, color: grey });
  y -= 28;
  const top = y;
  let low = y;
  ([[s.from, v.seller, L], [s.to, v.buyer, 300]] as const).forEach(([label, p, x]) => {
    y = top;
    put(label, x, { size: 9, color: grey });
    y -= 14;
    const extra = [p.vatId && `${s.vatId} ${p.vatId}`, p.taxId && `${s.taxId} ${p.taxId}`, p.contact, p.phone, p.email].filter(Boolean) as string[];
    wrap(p.name, 230, 11, b).forEach((r) => (put(r, x, { size: 11, bold: true }), (y -= 14)));
    [...p.lines, ...extra].flatMap((r) => wrap(r, 230, 10)).forEach((r) => (put(r, x), (y -= 13)));
    low = Math.min(low, y);
  });
  y = low - 14;
  const meta: [string, string][] = [[s.date, day(v.date)], [s.delivery, day(v.delivery)], [s.period, v.period ? v.period.map(day).join(" – ") : ""], [s.due, day(v.due)], [s.order, v.order], [s.contract, v.contract], [s.buyerRef, v.buyerRef], [s.preceding, v.preceding]];
  meta.filter(([, x]) => x).forEach(([k, x]) => {
    need(14);
    put(k, L, { color: grey });
    put(x, 170);
    y -= 14;
  });
  y -= 12;
  if (v.items.length) {
    need(40);
    put(s.item, L, { size: 9, color: grey });
    put(s.qty, 350, { size: 9, color: grey, right: true });
    put(s.price, 430, { size: 9, color: grey, right: true });
    put(s.vat, 470, { size: 9, color: grey, right: true });
    put(s.total, R, { size: 9, color: grey, right: true });
    y -= 6;
    rule();
    y -= 14;
    for (const i of v.items) {
      const name = wrap(i.name, 220, 10, b);
      const desc = [i.desc, i.note, ...i.extras.map((e) => `${e.reason}: ${e.charge ? "+" : "-"}${money(e.amount)}`)].filter(Boolean).flatMap((d) => wrap(d, 220, 9));
      need(name.length * 13 + Math.min(desc.length, 6) * 11 + 10);
      const none = i.info && !Number.isFinite(i.qty) && !Number.isFinite(i.total);
      if (!none) put(`${num(i.qty)} ${unitName(i.unit, lang === "de")}`, 350, { right: true });
      if (!none) put(`${priceText(i.price, v.currency, lang)}${i.per !== 1 ? ` / ${num(i.per)}` : ""}`, 430, { right: true });
      put(Number.isFinite(i.rate) ? `${num(i.rate)} %` : "", 470, { right: true });
      if (!none) put(money(i.total), R, { right: true });
      name.forEach((r) => (put(r, L, { bold: true }), (y -= 13)));
      desc.forEach((r) => (need(12), put(r, L, { size: 9, color: grey }), (y -= 11)));
      y -= 3;
      rule();
      y -= 14;
    }
  }
  const row = (k: string, x: string, bold = false) => {
    need(18);
    put(k, 300, { bold, size: bold ? 12 : 10 });
    put(x, R, { bold, right: true, size: bold ? 12 : 10 });
    y -= bold ? 20 : 15;
  };
  v.extras.forEach((e) => row(e.reason, `${e.charge ? "+" : "-"}${money(e.amount)}`));
  row(s.net, money(v.sums.net));
  v.taxes.forEach((t) => row(s.taxOn(`${num(Number.isFinite(t.rate) ? t.rate : 0)} %`, money(t.basis)), money(t.amount)));
  row(s.gross, money(v.sums.gross));
  if (v.sums.prepaid) row(s.prepaid, `-${money(v.sums.prepaid)}`);
  if (v.sums.rounding) row(s.rounding, money(v.sums.rounding));
  row(s.payable, money(v.sums.payable), true);
  y -= 8;
  const block = (title: string, t: string) => {
    if (!t.trim()) return;
    need(30);
    put(title, L, { size: 9, color: grey });
    y -= 13;
    wrap(t, R - L, 10).forEach((r) => (need(14), put(r, L), (y -= 13)));
    y -= 8;
  };
  if (v.pay.iban) block(s.pay, [v.pay.name || v.seller.name, `IBAN ${v.pay.iban.replace(/(.{4})/g, "$1 ").trim()}`, v.pay.bic && `BIC ${v.pay.bic}`, `${s.reference}: ${v.pay.reference || v.number}`].filter(Boolean).join("\n"));
  block(s.terms, readTerms(v.terms, lang, money));
  block(s.notes, [...v.notes, ...v.taxes.map((t) => t.reason).filter(Boolean)].join("\n"));
  doc.getPages().forEach((p, i, all) => p.drawText(safe(`${s.readNote}   ${i + 1}/${all.length}`), { x: L, y: 30, size: 8, font: f, color: grey }));
  return new Blob([(await doc.save()) as BlobPart], { type: "application/pdf" });
}
