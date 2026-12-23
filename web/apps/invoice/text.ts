import type { Line } from "@/apps/pdf/lines";
import { ibanOk, type Invoice, type Party, type Tax } from "./parse";

/**
 * Reads an ordinary PDF invoice from its printed text. There is no data inside such a file, so this
 * works with the words people look for themselves ("Rechnungsnummer", "zu zahlen") and with the
 * arithmetic between the amounts. The result is a proposal: the app shows it next to the page.
 */

const clean = (t: string) => t.replace(/[\u00a0\u2000-\u200a\u202f]/g, " ").replace(/[\u200b\ufeff\u00ad]/g, "").replace(/\s+/g, " ").trim();

/* ---------- values ---------- */
const MONTHS = ["jan|jän", "feb|fév|fev", "m[aä]r|mrz", "apr|avr", "ma[iy]", "jun|juin", "jul|juil", "aug|aoû", "sep", "o[ck]t", "nov", "de[cz]|déc"];
const DATE = /(?<!\d)(?:(\d{4})[-./](\d{1,2})[-./](\d{1,2})|(\d{1,2})\s?[./-]\s?(\d{1,2})\s?[./-]\s?(\d{4}|\d{2}))(?![\d])/;
const WORD_DATE = /(?<!\d)(\d{1,2})(?:\.|st|nd|rd|th|er)?\s*(\p{L}{3,9})\.?\s*,?\s*(\d{4})(?!\d)|(?<!\p{L})(\p{L}{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?\s*,?\s*(\d{4})(?!\d)/u;
export function readDate(t: string, dayFirst = true): string {
  const iso = (y: string, m: number, d: number) => {
    const year = y.length === 2 ? `20${y}` : y;
    return +year >= 1990 && +year < 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31 ? `${year}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}` : "";
  };
  const a = DATE.exec(t);
  if (a) {
    if (a[1]) return iso(a[1], +a[2], +a[3]);
    const swap = +a[5] > 12 || (!dayFirst && +a[4] <= 12);
    return swap ? iso(a[6], +a[4], +a[5]) : iso(a[6], +a[5], +a[4]);
  }
  const b = WORD_DATE.exec(t);
  if (!b) return "";
  const month = MONTHS.findIndex((m) => new RegExp(`^(?:${m})`, "i").test(b[2] ?? b[4])) + 1;
  return month ? iso(b[3] ?? b[6], month, +(b[1] ?? b[5])) : "";
}

/** Amounts always have two decimals here; anything else is a quantity, a number or a percentage. */
const MONEY = /(?<![\d.,])([-−–]\s?)?(\d{1,3}(?:[.,'’ ]\d{3})+|\d+)[.,](\d{2})(?![\d]|[.,]\d|\s?%)/g;
export const amounts = (t: string) => [...t.replace(DATE, " ").matchAll(MONEY)].map((m) => (m[1] ? -1 : 1) * Number(`${m[2].replace(/\D/g, "")}.${m[3]}`));
const near = (a: number, b: number) => Math.abs(a - b) < 0.015;

/** Longest first, so a following BIC is not swallowed: the check digits decide where it ends. */
function ibans(t: string) {
  const out: string[] = [];
  for (const m of t.toUpperCase().matchAll(/(?<![A-Z0-9])[A-Z]{2}\s?\d{2}(?:[\s.]?[A-Z0-9]){11,40}/g)) {
    const s = m[0].replace(/[^A-Z0-9]/g, "");
    const want = { DE: 22, AT: 20, CH: 21, LU: 20, NL: 18, BE: 16, FR: 27, IT: 27, ES: 24, PL: 28 }[s.slice(0, 2)];
    for (const n of want ? [want] : Array.from({ length: 20 }, (_, i) => 34 - i)) {
      if (s.length >= n && ibanOk(s.slice(0, n)) && (!/^(?:DE|AT|BE|ES|PL)/.test(s) || /^\d+$/.test(s.slice(2, n)))) {
        out.push(s.slice(0, n));
        break;
      }
    }
  }
  return out;
}

/* ---------- finding a value by its label ---------- */
type Hit = { v: string; at: number };
/** The value stands behind the label, in the next cell, or below it, as in a table heading. */
function labelled(lines: Line[], label: RegExp, read: (t: string) => string, not?: RegExp): Hit | null {
  for (const [i, line] of lines.entries()) {
    for (const [k, c] of line.entries()) {
      const m = label.exec(c.t);
      if (!m || not?.test(c.t)) continue;
      const rest = c.t.slice(m.index + m[0].length).replace(/^[\s:.#–-]+/, "");
      const own = read(rest);
      if (own) return { v: own, at: i };
      const right = rest ? undefined : line[k + 1];
      if (right && read(right.t.replace(/^[\s:]+/, ""))) return { v: read(right.t.replace(/^[\s:]+/, "")), at: i };
      for (const below of lines.slice(i + 1, i + 3)) {
        const near = below.filter((b) => b.x < c.x + c.w + 12 && b.x + b.w > c.x - 12).map((b) => read(b.t)).find(Boolean);
        if (near) return { v: near, at: i };
        // Right-aligned values in a narrow box: the label is the last cell of its line.
        const alone = k === line.length - 1 && line[k].x > 200 ? below.at(-1) : undefined;
        if (alone && alone.x > c.x && read(alone.t)) return { v: read(alone.t), at: i };
      }
    }
  }
  return null;
}

const NUMBER = [
  /(?:rechnungs?|(?<!\p{L})(?:rg|re)\.?|beleg)(?:\s?\(\d+\))?\s?-?\s?(?:nummer|nr\b\.?|no\b\.?)|(?:invoice|bill|facture|factuur)\s*(?:number|num\b\.?|no\b\.?|nr\b\.?|n°|#|id\b)|num[ée]ro de (?:la )?facture|factuurnummer/iu,
  /^\s*(?:rechnung|invoice|facture|gutschrift|stornorechnung|abschlagsrechnung|schlussrechnung|credit note|avoir)\s*(?:nr\.?|no\.?|n°|#|:)?(?=\s|:|$)/i,
];
const readNumber = (t: string) => {
  const m = /^(?:nr\.?|no\.?|#)?\s*([A-Z]{1,5}[ -]?(?=\d))?([A-Z0-9][\w/.\-–]*)/i.exec(t);
  const v = m ? `${m[1] ?? ""}${m[2]}`.replace(/[.,:–-]+$/, "").trim() : "";
  return v.length <= 32 && /\d/.test(v) && !/^\d{1,2}$/.test(v) && !readDate(v) && !ibans(v).length ? v : "";
};

const TITLED = /(?:rechnung|invoice|gutschrift|korrektur)\s.*\d.*\s(?:vom|dated|issued at|of)\s/i;
const ISSUED = [/rechnungs?\s?-?\s?datum|datum der rechnung|ausstellungsdatum|beleg\s?-?datum|invoice date|date of issue|issue date|issued(?: on)?|date de (?:la )?facture|factuurdatum/i, /(?<!\p{L})(?:datum|date)\b/iu];
const NOT_ISSUED = /liefer|leistung|fällig|zahlungs|bestell|auftrag|versand|due|deliver|ship|order|period|zeitraum|geburt|druck|échéance|verval/i;
const DUE = /fällig(?:keit)?(?:sdatum|stag)?(?:\s+(?:am|bis|zum))?|zahlbar\s+(?:bis|zum)(?:\s+(?:zum|spätestens))?|zu zahlen bis(?:\s+zum)?|zahlung\s?(?:s?ziel|bis)(?:\s+zum)?|bis (?:spätestens )?zum|netto bis(?: zum)?|due (?:date|on|by)|payment due|payable by|remit (?:until|by)|pay by|date d'échéance|vervaldatum/i;

const GROSS = [
  /zu zahlen(?:der betrag)?|zahlbetrag|noch offen|offener betrag|amount due|balance due|total due|amount payable|due payable|à payer|te betalen/i,
  /rechnungs\s?-?(?:betrag|summe|endbetrag|total)|(?:gesamt|end)\s?-?(?:betrag|summe|preis)|brutto(?!\s?-?\s?preis)\s?-?(?:betrag|summe|wert)?|(?:invoice|grand) total|total (?:ttc|incl|gross|amount|inkl|eur)|totaal/i,
  /(?<!\p{L})(?:summe|gesamt|total|betrag)(?!\p{L})/iu,
];
const NET = /netto\s?-?(?:betrag|summe|preis|wert)?|zwischensumme|sub\s?-?total|net (?:amount|amout|total)|total (?:ht|net|excl)|warenwert|summe ohne/i;
const IS_NET = /netto|zwischensumme|sub\s?-?total|\bnet\b|\bht\b|excl|ohne (?:mwst|ust|mehrwert|umsatz)|zzgl|übertrag|carried|zuschl|abschl|rabatt|skonto|anzahlung|steuer(?:betrag|summe)|basis|(?:vat|tax) total|total (?:tax|discount)/i;
const TAX = /m(?:ehr)?w(?:er)?t?\.?\s?-?st(?:euer)?\.?|mwst|(?<!\p{L})ust\.?(?!\s?-?\s?id)|umsatzsteuer(?!\s?-?\s?id)|(?<!\p{L})(?:vat|tva|btw|tax|taxes|steuer(?:betrag|summe)?)(?!\s?(?:id|no|nr|reg|number))(?!\p{L})/iu;
const RATE = /(?<![\d.,])(\d{1,2}(?:[.,]\d{1,2})?)\s?%/;
const RATES = [19, 7, 16, 5, 20, 10, 13, 8.1, 7.7, 2.6, 2.5, 3.8, 21, 9, 6, 5.5, 22, 25, 23, 8, 17, 14, 12, 18];

type Side = { name: string; lines: string[] };
const LEGAL = /(?<!\p{L})(?:g?gmbh(?:\s?&\s?co\.?\s?kgaa?)?|mbh|ag|ug(?:\s?\(haftungsbeschränkt\))?|kg|kgaa|ohg|gbr|e\.\s?k\.?|e\.\s?v\.?|eg|se|partg(?:\s?mbb)?|ltd\.?|limited|inc\.?|llc|corp\.?|s\.?\s?à\.?\s?r\.?\s?l\.?|sàrl|sarl|sas|s\.a\.|b\.?v\.?|plc|oy|gesmbh)(?!\p{L})/iu;
const TOWN = /(?<!\d)(?:D-|DE-|A-|CH-)?\d{4,5}\s+\p{Lu}[\p{L}.\-/ ]+/u;
const STREET = /\p{L}[\p{L}.\- ]*(?:str(?:\.|a(?:ß|ss)e)|weg|platz|allee|gasse|ring|damm|ufer|street|road|avenue|rue)\b.*\d|postfach\s*\d/iu;
const NO_NAME = /^(?:attn|(?:firmen|haupt)?sitz(?!\p{L})|geschäftsf|bankverb|registerg|seite|page|rechnung|\S+rechnung|invoice|facture|avoir|credit note|kunden(?:-?nr|nummer)|(?:liefer|rechnungs|kunden)?(?:adresse|anschrift)|(?:delivery|shipping|billing) address|adresse de|name|nummer|globale|gln|waren|liefer(?:ant|schein)$|käufer|verkäufer|betreff|bemerkung|positions?|beschreibung|description|[\d[(*]|datum|date|tel|fax|telefon|e-?mail|www|http|iban|bic|bank|ust|steuer|an\b|to\b|von\b|from\b|original|kopie|duplikat|\W*$)|[\w.]+@|@/iu;

/** Sender line above the address field, then the address itself. */
function parties(lines: Line[], text: string): { seller: Side; buyer: Side } {
  const seller: Side = { name: "", lines: [] };
  const buyer: Side = { name: "", lines: [] };
  const flat = lines.flatMap((l, i) => l.map((c) => ({ ...c, i })));
  const cut = (t: string) => t.split(/\s*[·•●|*∙;,]\s*|\s+[-–—]\s+/).map((x) => x.trim()).filter(Boolean);
  const sender = flat.slice(0, 80).find((c) => cut(c.t).length >= 3 && TOWN.test(c.t) && !/iban|tel|fax|@/i.test(c.t));
  if (sender) {
    const p = cut(sender.t);
    seller.name = p[0];
    seller.lines = p.slice(1).filter((x) => STREET.test(x) || /\d/.test(x)).slice(0, 3);
  }
  // Address blocks: a line with a postcode, going up along the same left edge.
  const blocks = flat.filter((c) => c !== sender && c.t.length < 60 && new RegExp(`^${TOWN.source}`, "u").test(c.t)).slice(0, 4).map((town) => {
    const up: string[] = [town.t];
    let edge = town.i;
    for (let i = town.i - 1; i >= 0 && town.i - i <= 7 && up.length < 6; i--) {
      const c = lines[i].find((x) => Math.abs(x.x - town.x) < 6);
      if (!c) {
        if (edge - i > 1) break;
        continue;
      }
      if (c.t === sender?.t || NO_NAME.test(c.t) || c.t.length > 60) break;
      up.unshift(c.t);
      edge = i;
    }
    return { name: up.length > 1 ? up[0].replace(/^(?:firma|herrn?|frau)$/i, up[1]).replace(/^(?:herrn?|frau)\s+(?=\p{L})/iu, "") : "", lines: up.slice(1), at: town.i };
  }).filter((b) => b.name && b.lines.length);
  // Forms name both sides: "Verkäufer", "Bill to", and the name stands below or behind "Name:".
  const headed = (label: RegExp): Side | null => {
    for (const [i, line] of lines.entries()) {
      const c = line.find((x) => label.test(x.t));
      if (!c) continue;
      const got: string[] = [];
      for (const below of lines.slice(i + 1, i + 9)) {
        const name = below.findIndex((b) => /^(?:firmen)?name\s*:?$/i.test(b.t));
        if (name >= 0 && below[name + 1]) return { name: below[name + 1].t, lines: [] };
        const b = below.find((x) => Math.abs(x.x - c.x) < 16);
        if (!b || (NO_NAME.test(b.t) && !(got.length && /^\d/.test(b.t))) || b.t.length > 60) continue;
        got.push(b.t);
        if (TOWN.test(b.t)) break;
      }
      if (got.length) return { name: got[0], lines: got.slice(1, 5) };
    }
    return null;
  };
  const from = headed(/^(?:rechnungs(?:er)?steller|verkäufer|lieferant|seller|sold by|from|vendor)\s*:?$/i);
  const billed = headed(/^(?:rechnungsempfänger|käufer(?:\/leistungsempfänger)?|leistungsempfänger|rechnungs(?:anschrift|adresse)|rechnung an|kunde|bill(?:ed)? to|buyer|customer|sold to|invoice to|adresse de facturation)\s*:?$/i);
  const holder = /(?:kontoinhaber(?:in)?|account (?:holder|name)|empfänger)\s*:?\s*([^\n:]{3,60})/i.exec(text)?.[1]?.split(/\s{2,}|,|\bIBAN\b|\bBIC\b/)[0].trim();
  // The seller's name comes back in the footer, next to the bank and tax details.
  const count = (n: string) => text.toLowerCase().split(n.toLowerCase()).length - 1;
  const firms = [...new Set(flat.filter((c) => LEGAL.test(c.t) && c.t.length < 90 && !NO_NAME.test(c.t)).map((c) => cut(c.t).find((x) => LEGAL.test(x)) ?? c.t))].filter((n) => n.length > 4 && n.length < 70);
  if (from) Object.assign(seller, from);
  if (!seller.name) {
    const other = firms.filter((n) => n !== blocks[0]?.name || firms.length === 1);
    seller.name = holder ?? other.sort((a, b) => count(b) - count(a))[0] ?? flat.slice(0, 12).find((c) => /\p{L}{3}/u.test(c.t) && c.t.length < 50 && !NO_NAME.test(c.t) && c.t !== blocks[0]?.name)?.t ?? "";
  }
  const own = blocks.find((b) => b.name === seller.name);
  if (own && !seller.lines.length) seller.lines = own.lines;
  const to = billed ?? blocks.find((b) => b !== own && !(seller.name && b.name.includes(seller.name)));
  if (to) Object.assign(buyer, { name: to.name, lines: to.lines });
  seller.name = seller.name.replace(/^(?:sold by|verkauf(?:t)? (?:von|durch)|verkäufer|seller|from|firma|vendor)\s*:?\s*/i, "");
  return { seller, buyer };
}

/** Net, tax and total. Labels give the candidates, the arithmetic between them has the last word. */
function sums(lines: Line[], credit: boolean) {
  const rows = lines.map((l) => l.map((c) => c.t).join("  "));
  const all = rows.flatMap(amounts);
  const pick = (label: RegExp, not?: RegExp) => {
    const out: number[] = [];
    rows.forEach((r, i) => {
      if (!label.test(r) || not?.test(r)) return;
      const own = amounts(r);
      // "(Netto: 147,48 €) sind 28,02 € enthalten": in a sentence the amount right behind the word counts.
      const next = new RegExp(`(?:${label.source})\\s*:?\\s*(?:€|EUR)?\\s*(?=\\d)`, label.flags).exec(r);
      const close = next && own.length > 1 && /[()]|\p{L}{3,}.*\p{L}{3,}.*\d.*\p{L}{3,}/u.test(r) ? amounts(r.slice(next.index + next[0].length).split(/\s(?=\p{L})/u)[0])[0] : undefined;
      if (own.length) return void out.push(close ?? own[own.length - 1]);
      // A heading row with the amounts below it, unless it is the heading of the item list.
      if (label !== NET && /menge|anzahl|quantity|\bqty\b|einzelpreis|unit|beschreibung|bezeichnung|description|artikel|produkt|product|qté|aantal/i.test(r)) return;
      const k = lines[i].findIndex((c) => label.test(c.t) && !not?.test(c.t));
      const c = lines[i][k];
      for (const below of lines.slice(i + 1, i + 3)) {
        const v = c && below.filter((b) => b.x < c.x + c.w + 12 && b.x + b.w > c.x - 12).flatMap((b) => amounts(b.t));
        if (v?.length) return void out.push(v[v.length - 1]);
      }
    });
    return out;
  };
  /** "19 %  54,61  10,37": basis and tax side by side, also without the word tax. */
  const pair = (r: string) => {
    const rate = Number((RATE.exec(r)?.[1] ?? "0").replace(",", "."));
    const own = amounts(r);
    return rate > 0 && own.some((b) => own.some((a) => a !== b && Math.abs((b * rate) / 100 - a) < 0.02));
  };
  const taxRows = rows.filter((r) => RATE.test(r) && ((TAX.test(r) && amounts(r).length) || pair(r)));
  const taxes: Tax[] = [];
  for (const r of taxRows) {
    const rate = Number(RATE.exec(r)![1].replace(",", "."));
    const own = amounts(r);
    // "19 % MwSt auf 100,00: 19,00" names the basis as well.
    const amount = own.find((a) => own.some((b) => b !== a && Math.abs((b * rate) / 100 - a) < 0.02)) ?? own[own.length - 1];
    const basis = own.find((b) => b !== amount && Math.abs((b * rate) / 100 - amount) < 0.02) ?? NaN;
    if (rate > 0 && rate <= 27 && !taxes.some((t) => t.rate === rate)) taxes.push({ cat: "S", rate, basis, amount, reason: "" });
  }
  const gross = GROSS.flatMap((g) => pick(g, IS_NET).reverse()).filter((x) => x > 0 || credit);
  const net = pick(NET, /brutto|inkl/i).reverse();
  const taxed = [taxes.reduce((a, t) => a + t.amount, 0), ...pick(TAX, GROSS[1])].filter((x) => x !== 0);
  const fits = (g: number) => {
    for (const n of [...net, ...all]) {
      const t = g - n;
      // No tax is higher than what it is charged on, otherwise the two have been mixed up.
      if (n === g || !(Math.abs(t) > 0.004) || Math.abs(n) >= Math.abs(g) || Math.abs(t) > Math.abs(n)) continue;
      const known = net.includes(n) && all.some((x) => near(x, t));
      const together = rows.some((r) => [g, n, t].every((x) => amounts(r).some((y) => near(x, y))));
      if (known || together || taxed.some((x) => near(x, t)) || (all.some((x) => near(x, t)) && RATES.some((r) => Math.abs((n * r) / 100 - t) < 0.02 + Math.abs(n) * 0.00005))) return { gross: g, net: n, tax: Math.round(t * 100) / 100 };
    }
    return null;
  };
  let best: { gross: number; net: number; tax: number } | null = null;
  for (const g of gross) if ((best = fits(g))) break;
  // Several rates: the bases and taxes of the tax table make up the total.
  const basis = taxes.reduce((a, t) => a + t.basis, 0);
  const total = gross.find((g) => near(basis + taxes.reduce((a, t) => a + t.amount, 0), g));
  if (!best && total !== undefined) best = { gross: total, net: Math.round(basis * 100) / 100, tax: Math.round((total - basis) * 100) / 100 };
  if (!best && !gross.length) for (const g of [...new Set(all)].sort((a, b) => b - a)) if ((best = fits(g))) break;
  if (!best) {
    const g = gross.find((x) => x !== 0) ?? NaN;
    const free = pick(TAX).includes(0) || rows.some((r) => /§\s?19|kleinunternehmer|steuerfrei|umsatzsteuerfrei|reverse charge|steuerschuldnerschaft|tax exempt|§\s?13b/i.test(r));
    best = { gross: g, net: free ? g : NaN, tax: free ? 0 : NaN };
  }
  const good = taxes.length && near(taxes.reduce((a, t) => a + t.amount, 0), best.tax);
  const rate = RATES.find((r) => Math.abs((best!.net * r) / 100 - best!.tax) < 0.02 + Math.abs(best!.net) * 0.00005);
  const list = good ? taxes.map((t) => (taxes.length === 1 && !Number.isFinite(t.basis) ? { ...t, basis: best!.net } : t)) : best.tax > 0 && rate ? [{ cat: "S", rate, basis: best.net, amount: best.tax, reason: "" }] : [];
  // Instalments already paid: less is due than the invoice comes to.
  const due = pick(GROSS[0], IS_NET).find((x) => x > 0 && x < best!.gross) ?? best.gross;
  return { ...best, due, taxes: list };
}

/** Words that name the document as something else, near the top. */
const OTHER = /^\W*(?:angebot|kostenvoranschlag|auftragsbestätigung|bestellbestätigung|lieferschein|mahnung|zahlungserinnerung|kontoauszug|quotation|quote|estimate|order confirmation|delivery note|packing list|statement of account|bill of lading|purchase order)\b/i;

export type Found = { invoice: Invoice; /** certain enough to offer it as an invoice without being asked */ sure: boolean; /** at least the words fit */ maybe: boolean };

export function readText(input: Line[]): Found {
  const lines = input.map((l) => l.map((c) => ({ ...c, t: clean(c.t) })).filter((c) => c.t)).filter((l) => l.length);
  const rows = lines.map((l) => l.map((c) => c.t).join("  "));
  const text = rows.join("\n");
  const english = !/rechnung|betrag|datum|mwst|ust/i.test(text);
  // 03/04 is March or April: another date in the document may settle it, otherwise dollars point to the US order.
  const slashed = [...text.matchAll(/(?<!\d)(\d{1,2})\/(\d{1,2})\/\d{4}/g)];
  const first = slashed.some((m) => +m[1] > 12);
  const us = !first && (slashed.some((m) => +m[2] > 12) || (english && /\$|USD/.test(text) && !/€|EUR|£/.test(text)));
  const date = (t: string) => readDate(t, !us);

  const number = NUMBER.map((l) => labelled(lines, l, readNumber)).find(Boolean)?.v ?? "";
  const behind = (r: string) => (TITLED.test(r) ? date(r.split(/\s(?:vom|dated|issued at|of)\s/i).at(-1)!) : "");
  const loose = () => rows.filter((r) => !NOT_ISSUED.test(r)).map(date).find(Boolean) ?? "";
  const issued = rows.map(behind).find(Boolean) ?? ISSUED.map((l) => labelled(lines, l, date, NOT_ISSUED)).find(Boolean)?.v ?? loose();
  let due = labelled(lines, DUE, date)?.v ?? "";
  if (!due && issued) {
    // "Payable within 14 days": the longest period that is not about a cash discount.
    const days = rows.filter((r) => /zahlbar|zahlungsziel|zahlung|überweis|begleichen|payable|payment|within|net \d/i.test(r)).flatMap((r) => r.split(/[.;,]\s/)).filter((r) => !/skonto|discount/i.test(r)).flatMap((r) => [...r.matchAll(/(?<!\d)(\d{1,3})\s*(?:kalender|bank|werk)?(?:tagen?|days)\b/gi)].map((m) => +m[1]));
    if (days.length) due = new Date(Date.parse(issued) + Math.max(...days) * 864e5).toISOString().slice(0, 10);
  }
  const { seller, buyer } = parties(lines, text);
  const credit = rows.slice(0, 40).some((r) => /^\W*(?:gutschrift|stornorechnung|rechnungskorrektur|credit note|avoir)(?!\p{L})/iu.test(r));
  const s = sums(lines, credit);
  const notMine = rows.filter((r) => !/(?<!\p{L})(?:ihre|kunden|your|customer|buyer|käufer)/iu.test(r)).join("\n");
  const vat = /(?<![A-Z0-9])(DE\s?(?:\d\s?){9}|ATU\s?\d{8}|CHE[- ]?\d{3}\.?\d{3}\.?\d{3}|(?:FR|NL|BE|IT|ES|PL|LU|IE|GB|DK|SE|CZ|PT|FI)\s?[0-9A-Z]{2}\s?\d{5,10}(?:B\d{2})?)(?![\dA-Z])/;
  const vatId = [notMine, text].map((t) => vat.exec(t.split("\n").filter((r) => /ust|umsatzsteuer|vat|tva|btw|uid|steuer|tax/i.test(r)).join("\n"))?.[1]).find(Boolean) ?? labelled(lines, /ust\.?\s?-?\s?id(?:ent)?\.?(?:\s?-?\s?(?:nr|nummer)\.?)?|vat (?:id|no|number)/i, (t) => vat.exec(t)?.[1] ?? "")?.v ?? "";
  const no = "\\d{2,3}\\s?\\/\\s?\\d{3,4}\\s?\\/\\s?\\d{4,5}|\\d{5}\\s?\\/\\s?\\d{5}|\\d{10,13}";
  const taxLabel = "(?:steuer\\s?-?\\s?(?:nummer|nr\\b\\.?)|st\\.?\\s?-?\\s?nr\\b\\.?|tax (?:no|number)\\b\\.?)";
  const taxId = new RegExp(`${taxLabel}\\s*:?\\s*(${no})`, "i").exec(notMine)?.[1]
    ?? labelled(lines, new RegExp(`(?<!\\p{L})${taxLabel}`, "iu"), (t) => new RegExp(`^\\s*(${no})\\s*$`).exec(t)?.[1] ?? "")?.v ?? "";
  // In a narrow footer the last digits of an IBAN wrap into the next line of the same column.
  const wrapped = lines.flatMap((l, i) => l.filter((c) => /[A-Z]{2}\s?\d{2}(?:\s?[\dA-Z]){6,}\s*$/.test(c.t) && !ibans(c.t).length).flatMap((c) => {
    const below = lines[i + 1]?.find((b) => Math.abs(b.x - c.x) < 6);
    return below && /^[\dA-Z ]{1,16}$/.test(below.t) ? ibans(`${c.t} ${below.t}`) : [];
  }));
  const iban = ibans(notMine)[0] ?? wrapped[0] ?? ibans(text)[0] ?? "";
  // The customer's own bank may stand in the text as well: the BIC closest to the IBAN belongs to it.
  const at = rows.findIndex((r, i) => iban && ibans(`${r} ${rows[i + 1] ?? ""}`).includes(iban));
  const bic = rows
    .flatMap((r, i) => [...r.matchAll(/(?:bic|swift)[^A-Z0-9]*(?:code)?[^A-Z0-9]*([A-Z]{6}[A-Z0-9]{2}(?:[A-Z0-9]{3})?)(?![A-Z0-9])/gi)].map((m) => ({ v: m[1].toUpperCase(), far: at < 0 ? i : Math.abs(i - at) })))
    .sort((a, b) => a.far - b.far)[0]?.v ?? "";
  const currency = /CHF|SFr\b/.test(text) && !/€|\bEUR\b/.test(text) ? "CHF" : /€|\bEUR\b/i.test(text) ? "EUR" : /\$|\bUSD\b/.test(text) ? "USD" : /£|\bGBP\b/.test(text) ? "GBP" : /₹|\bINR\b|\bRs\b/.test(text) ? "INR" : "EUR";
  // A payment code for something already paid or collected would make people pay twice.
  const paid = /bereits (?:bezahlt|beglichen)|betrag (?:dankend )?erhalten|dankend erhalten|bezahlt (?:per|mit|am|via)|zahlung(?:sart)?\s*:?\s*(?:per\s+)?(?:paypal|kreditkarte|karte|bar\b|vorkasse|klarna)|paid (?:by|with|via|on|in full)|payment received|\bPAID\b/i.test(text);
  const debit = /lastschrift|bankeinzug|abgebucht|wird (?:\p{L}+ ){0,8}eingezogen|sepa\s?-?\s?mandat|direct debit|abbuch/iu.test(text);
  
  const invoice: Invoice = {
    syntax: "TEXT", profile: "", type: credit ? "381" : "380", number, date: issued, due, delivery: "", period: null, currency,
    notes: [], terms: "", buyerRef: "", order: "", contract: "", preceding: "",
    seller: { ...seller, vatId, taxId, register: "", contact: "", phone: "", email: "" },
    buyer: { ...buyer, vatId: "", taxId: "", register: "", contact: "", phone: "", email: "" },
    payee: "", pay: { code: paid ? "paid" : debit ? "59" : "", iban, bic, name: "", reference: "", mandate: "" },
    items: [], extras: [], taxes: s.taxes,
    sums: { lines: NaN, allowances: 0, charges: 0, net: s.net, tax: s.tax, gross: s.gross, prepaid: s.due < s.gross ? s.gross - s.due : 0, rounding: 0, payable: s.due },
    files: [],
  };
  const named = /rechnung|invoice|faktura|gutschrift|credit note|factuur|facture/i.test(text);
  // "Auftragsbestätigung / Rechnung" is both, and the invoice is what counts.
  const other = rows.slice(0, 40).some((r) => r.split("  ").some((c) => OTHER.test(c) && !/(?<!\p{L})(?:rechnung|invoice)(?!\p{L})/iu.test(c))) && !rows.slice(0, 40).some((r) => /^\W*(?:rechnung|invoice)\b/i.test(r));
  const proof = [number, vatId || taxId, iban, Number.isFinite(s.tax), issued].filter(Boolean).length + (number && issued ? 1 : 0);
  return { invoice, maybe: named && !other, sure: named && !other && Number.isFinite(s.gross) && proof >= 3 };
}

/** Stored or typed values back in a shape the app can rely on. */
export function asInvoice(x: unknown): Invoice {
  const blank = readText([]).invoice;
  const o = (x && typeof x === "object" ? x : {}) as Partial<Invoice>;
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  const side = (p: Partial<Party> | undefined): Party => ({ ...blank.seller, name: str(p?.name), lines: Array.isArray(p?.lines) ? p.lines.filter((l) => typeof l === "string") : [], vatId: str(p?.vatId), taxId: str(p?.taxId) });
  const num = (v: unknown) => (typeof v === "number" ? v : NaN);
  return {
    ...blank, type: str(o.type) || "380", number: str(o.number), date: str(o.date), due: str(o.due), currency: str(o.currency) || "EUR",
    seller: side(o.seller), buyer: side(o.buyer),
    pay: { ...blank.pay, code: str(o.pay?.code), iban: str(o.pay?.iban), bic: str(o.pay?.bic) },
    sums: { ...blank.sums, net: num(o.sums?.net), tax: num(o.sums?.tax), gross: num(o.sums?.gross), payable: num(o.sums?.payable) },
  };
}

/** "1.234,56", "1,234.56" and "1234.5" as typed by a person; NaN for an empty field. */
export function readAmount(t: string) {
  const s = t.replace(/[^\d.,-]/g, "");
  const cut = Math.max(s.lastIndexOf(","), s.lastIndexOf("."));
  const decimals = cut >= 0 && s.length - cut - 1 <= 2 ? s.slice(cut + 1) : "";
  const whole = (decimals || cut === s.length - 1 ? s.slice(0, cut < 0 ? undefined : cut) : s).replace(/[.,]/g, "");
  return /\d/.test(whole + decimals) ? Number(`${whole || 0}.${decimals || 0}`) : NaN;
}
