import { AMBIGUOUS, FIRST } from "./names";

/**
 * Finds personal details in a text and swaps them for stable placeholders, so the text can be
 * given to an AI chat or a forum. restore() puts the real values back into the answer.
 * Everything is pattern matching on this device; it finds a lot, but never everything.
 */
export type Kind = "person" | "company" | "email" | "phone" | "address" | "iban" | "card" | "id" | "secret" | "link" | "ip" | "date" | "amount" | "custom";
export const KINDS: Kind[] = ["person", "company", "email", "phone", "address", "iban", "card", "id", "secret", "link", "ip", "date", "amount", "custom"];
export const DEFAULT_KINDS: Kind[] = ["person", "company", "email", "phone", "address", "iban", "card", "id", "secret", "link", "ip", "custom"];

type Lang = "en" | "de";
const TAG: Record<Kind, [string, string]> = {
  person: ["PERSON", "PERSON"], company: ["COMPANY", "FIRMA"], email: ["EMAIL", "EMAIL"], phone: ["PHONE", "TELEFON"], address: ["ADDRESS", "ADRESSE"], iban: ["IBAN", "IBAN"], card: ["CARD", "KARTE"],
  id: ["ID", "KENNUNG"], secret: ["SECRET", "GEHEIM"], link: ["LINK", "LINK"], ip: ["IP", "IP"], date: ["DATE", "DATUM"], amount: ["AMOUNT", "BETRAG"], custom: ["TERM", "BEGRIFF"],
};

export type Hit = { from: number; to: number; kind: Kind; value: string; tag: string };
export type Entry = { tag: string; kind: Kind; value: string; count: number };
export type Masked = { text: string; hits: Hit[]; entries: Entry[] };

type Raw = { from: number; to: number; kind: Kind; value: string };

/**
 * The text as the rules read it: letters with separate accents joined, hidden characters gone,
 * special spaces and hyphens plain. `pos` leads each character back to its place in the original.
 */
function flatten(text: string) {
  let flat = "";
  const pos: number[] = [];
  for (const m of text.matchAll(/\p{L}\p{M}+|[\s\S]/gu)) {
    const c = m[0].length > 1 ? m[0].normalize("NFC") : m[0];
    if (/^[\u00ad\u200b-\u200f\u2060\ufeff]$/.test(c)) continue;
    const plain = /^[\u00a0\u2000-\u200a\u202f\u3000]$/.test(c) ? " " : /^[\u2010-\u2012]$/.test(c) ? "-" : c;
    for (let i = 0; i < plain.length; i++) pos.push(m.index);
    flat += plain;
  }
  pos.push(text.length);
  return { flat, pos };
}

const luhn = (s: string) => {
  const d = s.replace(/\D/g, "");
  let sum = 0;
  for (let i = 0; i < d.length; i++) {
    let n = Number(d[d.length - 1 - i]);
    if (i % 2) n = n * 2 > 9 ? n * 2 - 9 : n * 2;
    sum += n;
  }
  return d.length >= 13 && d.length <= 19 && sum % 10 === 0;
};
const ibanValid = (v: string) => {
  const s = v.replace(/\s/g, "").toUpperCase();
  let r = 0;
  for (const c of s.slice(4) + s.slice(0, 4)) for (const d of /\d/.test(c) ? c : String(c.charCodeAt(0) - 55)) r = (r * 10 + Number(d)) % 97;
  return r === 1;
};

/** Length of an IBAN by country. One with a typing mistake is still somebody's account. */
const IBAN_LEN: Record<string, number> = { AT: 20, BE: 16, CH: 21, CZ: 24, DE: 22, DK: 18, ES: 24, FI: 18, FR: 27, GB: 22, IE: 22, IT: 27, LI: 21, LU: 20, NL: 18, NO: 15, PL: 28, PT: 25, SE: 24 };
const ibanLike = (v: string) => {
  const t = v.replace(/[ -]/g, "").toUpperCase();
  return ibanValid(t) || IBAN_LEN[t.slice(0, 2)] === t.length;
};
const MONTHS = "Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember";
/** Town after a postcode, also "Bad Homburg" and "Frankfurt am Main". */
const TOWN = "(?:(?:Bad|Sankt|St\\.|Groß|Klein|Markt|Neu|Alt) )?\\p{Lu}[\\p{L}-]+(?:/\\p{Lu}\\p{L}+)?(?: (?:am|an der|im|in der|ob der|bei) \\p{Lu}[\\p{L}-]+)?";

const CAP = "(?:Mc|Mac|[OD]['’])?\\p{Lu}[\\p{Ll}’']+(?:-\\p{Lu}\\p{Ll}+)*";
const PARTICLE = "(?:von der|von dem|von|van der|van den|van|de la|de|di|zu|zur|al|el|bin)";
const SUR = `(?:${PARTICLE} )?${CAP}`;
/** Words that start a line or follow a name in letters but are not surnames. */
const NOT_NAME = new Set("Sehr Hallo Liebe Lieber Guten Mit Vielen Beste Viele Herr Frau Herrn Dr Prof Damen Herren Team Zusammen Alle Kollegen Kolleginnen Dear Hello Best Kind Mr Mrs Ms The And Und Oder Bitte Danke Ich Wir Sie Er Es Der Die Das Ein Eine Am Im In An Auf Von Zu Für Aus Bei Nach Montag Dienstag Mittwoch Donnerstag Freitag Samstag Sonntag Januar Februar März April Mai Juni Juli August September Oktober November Dezember Monday Tuesday Wednesday Thursday Friday Saturday Sunday January February March May June July October December".split(" "));

const RULES: { kind: Kind; re: RegExp; ok?: (m: RegExpExecArray) => boolean; group?: number }[] = [
  { kind: "email", re: /[\p{L}\d._%+-]+@[\p{L}\d-]+(?:\.[\p{L}\d-]+)*\.[\p{L}]{2,}/gu },
  { kind: "secret", re: /\beyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]*/g },
  { kind: "secret", re: /\b(?:sk|pk|rk|ghp|gho|ghs|github_pat|glpat|xox[abprs]|AKIA|AIza)[-_]?[A-Za-z0-9_-]{16,}/g },
  { kind: "secret", re: /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g },
  { kind: "secret", re: /\bBearer\s+([\w.~+/-]{8,}=*)/gi, group: 1 },
  // Long random keys: capital and small letters mixed with digits.
  { kind: "secret", re: /(?<![\w/-])(?=[\w-]*\d)(?=[\w-]*[a-z])(?=[\w-]*[A-Z])[\w-]{32,}(?![\w/-])/g },
  { kind: "secret", re: /\b(?:passwor[dt]|kennwort|passwd|pwd|pin|tan|puk|api[-_ ]?key|secret|token|zugangscode)\b["']?\s*(?:[:=]|ist|is|lautet)\s*:?\s*["'„“”»«]([^"'„“”»«\n]{3,})["'„“”»«]/giu, group: 1 },
  { kind: "secret", re: /\b(?:passwor[dt]|kennwort|passwd|pwd|pin|tan|puk|api[-_ ]?key|secret|token|zugangscode)\b["']?\s*(?:[:=]|ist|is|lautet)\s*:?\s*["']?([^\s"']{2,}[^\s"'.,;:)}\]])/giu, group: 1 },
  { kind: "link", re: /\b(?:[a-z][a-z0-9+.-]*:\/\/|www\.)[^\s<>"')\]]+[^\s<>"')\].,;:!?]/gi },
  { kind: "link", re: /(?<![\p{L}\d@._-])(?:[\p{L}\d](?:[\p{L}\d-]*[\p{L}\d])?\.)+(?:de|com|net|org|eu|at|ch|io|info|biz|shop|online|co\.uk)(?![\p{L}\d-]|\.\p{L})(?:\/[^\s<>"')\]]*[^\s<>"')\].,;:!?])?/giu },
  { kind: "iban", re: /\b[A-Z]{2}\d{2}(?:[ -]?[A-Z0-9]{4}){2,7}(?:[ -]?[A-Z0-9]{1,3})?\b/gi, ok: (m) => ibanLike(m[0]) },
  { kind: "iban", re: /\bIBAN\s*:?\s*([A-Z]{2} ?\d[\d ]{9,34}\d)/gi, group: 1 },
  { kind: "phone", re: /(?<![\p{L}])(?:tel(?:efon)?|mobil(?:e|funk)?|handy|fax|phone|cell|durchwahl|rufnummer)(?:-?(?:nummer|nr))?\.?\s*:?\s*(\+?\(?\d[\d ()/.-]{3,}\d)/giu, group: 1 },
  { kind: "card", re: /\b(?:\d[ -]?){12,18}\d\b/g, ok: (m) => luhn(m[0]) && /^[3-6]/.test(m[0]) },
  { kind: "id", re: /\b(?:DE ?\d{9}|ATU\d{8}|CHE[- ]?\d{3}\.?\d{3}\.?\d{3})\b/g },
  { kind: "id", re: /\b(?:steuer(?:liche )?-?(?:id|identifikations-?nummer|nummer|nr\.?)|idnr\.?|st\.?-?nr\.?|sozialversicherungsnummer|sv-nummer|versicherten-?(?:nummer|nr\.?)|versicherungs-?(?:nummer|nr\.?)|kunden-?(?:nummer|nr\.?)|personal-?(?:nummer|nr\.?)|vertrags-?(?:nummer|nr\.?)|rechnungs-?(?:nummer|nr\.?)|aktenzeichen|az\.?|ausweis-?(?:nummer|nr\.?)|customer (?:no\.?|number|id)|account (?:no\.?|number)|policy (?:no\.?|number)|invoice (?:no\.?|number)|ssn|passport (?:no\.?|number)|bic|swift|[\p{L}-]*(?:(?<!haus|zimmer|seiten|telefon|mobil|fax)nummer|referenz|kennzeichen|zeichen)|verwendungszweck|[\p{L}]+-?nr\.?|(?:order|member|reference|case|employee|patient|contract|tax) (?:no\.?|number|id))\s*(?:[:#]|ist|is|lautet)?\s*([\p{L}\d][\p{L}\d./-]*(?: \d[\d./-]*)*\d[\p{L}\d]*|(?<=(?:bic|swift)\s*:?\s*)[A-Z]{6}[A-Z\d]{2}(?:[A-Z\d]{3})?)/giu, group: 1 },
  { kind: "id", re: /\b\d{3}-\d{2}-\d{4}\b/g },
  // Court file, tax ID, tax number, social security, health insurance, number plate, VAT IDs of the neighbours.
  { kind: "id", re: /(?<!\d)\d{1,4} [A-Z][A-Za-z]{0,3} \d{1,5}\/\d{2}(?!\d)/g },
  { kind: "id", re: /(?<![\d+] ?)\d{2} \d{3} \d{3} \d{3}(?! ?\d)/g },
  { kind: "id", re: /(?<![\d/])\d{2,3}\/\d{3,4}\/\d{4,5}(?![\d/])/g },
  { kind: "id", re: /\b\d{2} ?\d{6} ?[A-Z] ?\d{3}\b/g },
  { kind: "id", re: /\b[A-Z]\d{9}\b/g },
  { kind: "id", re: /(?<![\p{L}\d-])\p{Lu}{1,3}-[A-Z]{1,2} ?\d{1,4}[EH]?(?![\p{L}\d-])/gu },
  { kind: "id", re: /\b(?:BE ?[01]\d{9}|FR ?[A-Z\d]{2} ?\d{9}|NL ?\d{9}B\d{2}|IT ?\d{11}|ES ?[A-Z\d]\d{7}[A-Z\d]|PL ?\d{10}|LU ?\d{8}|DK ?\d{8}|CZ ?\d{8,10}|GB ?\d{9})\b/g },
  // Dates stay by default, a date of birth does not.
  { kind: "id", re: /(?:geboren(?: am)?|geb\.?(?: am)?|(?<![\p{L}\d*)] ?)\*|geburtsdatum|geburtstag|born(?: on)?|date of birth|dob)\s*:?\s*(\d{1,2}\. ?\d{1,2}\. ?\d{2,4}|\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{2,4}|\d{1,2}\. \p{Lu}\p{Ll}+ \d{4}|\p{Lu}\p{Ll}+ \d{1,2}, \d{4})/giu, group: 1 },
  { kind: "ip", re: /\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b(?!\.\d)/g },
  { kind: "ip", re: /\b(?:[0-9a-f]{1,4}:){4,7}[0-9a-f]{1,4}\b/gi },
  { kind: "ip", re: /(?<![\w:])(?:[0-9a-f]{1,4}:){1,6}(?::[0-9a-f]{1,4}){1,6}(?![\w:])/gi },
  // Street with house number, optionally followed by postcode and town on the same or the next line.
  { kind: "address", re: new RegExp(`(?<![\\p{L}\\d])(?:(?:Am|An der|An den|Auf der|Auf dem|Im|In der|Zum|Zur|Unter den|Alte|Alter|Neue|Große|Kleine|Obere|Untere) )?\\p{Lu}[\\p{L}.-]*(?:[ -]\\p{Lu}[\\p{L}.-]*){0,2}(?:straße|strasse|str\\.|weg|allee|platz|gasse|ring|damm|ufer|chaussee|steig|pfad|markt|Straße|Strasse|Str\\.|Weg|Allee|Platz|Gasse|Ring|Damm|Ufer|Chaussee) \\d+ ?[a-zA-Z]?(?![\\p{L}\\d])(?:\\s*[-–/]\\s*\\d+)?(?:,?\\s*(?:(?:D|A|CH|AT|DE)-)?\\d{4,5} ${TOWN})?`, "gu") },
  // Streets without a typical ending: "Unter den Linden 77", or any name with a number and a postcode behind it.
  { kind: "address", re: new RegExp(`(?<![\\p{L}\\d])(?:Am|An der|An den|Auf der|Auf dem|Im|In der|In den|Zum|Zur|Unter den|Hinter der|Hinter dem) (?!(?:${MONTHS}|Jahr|Montag|Dienstag|Mittwoch|Donnerstag|Freitag|Samstag|Sonntag|Kapitel|Abschnitt|Absatz|Schritt|Punkt|Alter|Tag)(?!\\p{L}))\\p{Lu}[\\p{L}-]+(?: \\p{Lu}[\\p{L}-]+)? \\d{1,3} ?[a-z]?(?=\\s*(?:[,\\n]|$))`, "gu") },
  { kind: "address", re: new RegExp(`(?<![\\p{L}\\d])(?:\\p{L}+ ){0,2}\\p{Lu}[\\p{L}.-]+ \\d{1,4} ?[a-z]?,?\\s+(?:(?:D|A|CH|AT|DE)-)?\\d{5} ${TOWN}`, "gu") },
  { kind: "address", re: new RegExp(`(?<![\\p{L}\\d])(?:Postfach|P\\.? ?O\\.? Box)(?: \\d+)+(?:,?\\s*\\d{5} ${TOWN})?`, "gu") },
  { kind: "address", re: new RegExp(`(?<![\\p{L}\\d-])(?:D|A|CH|AT|DE)-\\d{4,5} ${TOWN}`, "gu") },
  { kind: "address", re: /\b\d{1,5} (?:\p{Lu}[\p{L}]+ ){1,3}(?:Street|St\.?|Avenue|Ave\.?|Road|Rd\.?|Lane|Ln\.?|Drive|Dr\.?|Boulevard|Blvd\.?|Court|Ct\.?|Way|Square|Terrace)(?![\p{L}])(?:, ?\p{Lu}[\p{L} ]+,? (?:[A-Z]{2} )?(?:\d{5}(?:-\d{4})?|[A-Z]{1,2}\d[A-Z\d]? ?\d[A-Z]{2}))?/gu },
  { kind: "address", re: new RegExp(`(?<![\\d€$.,])\\d{5} (?=\\p{Lu}\\p{Ll}|St\\.)${TOWN}(?=[\\s,.;:!?)]|$)`, "gu"), ok: (m) => !/^\d{5} (?:Euro|Stück|Einheiten|Mitarbeiter|Menschen|Besucher|Zeichen|Wörter|Kunden|Nutzer|Personen|Kilometer|Meter|Stunden|Tage|Jahre)/.test(m[0]) },
  { kind: "phone", re: /(?<![\p{L}\d.,/-])(?:(?:\+|00)[1-9]\d{0,2}[ ./-]?(?:\(0\)[ ./-]?)?|\(0\d{1,5}\)[ ./-]?|0[1-9]\d{1,4}[ ./-]{0,3})\d(?:[ ./-]{0,3}\d){4,11}(?![\d])/gu, ok: (m) => { const n = m[0].replace(/\D/g, "").length; return n >= 7 && n <= 16 && !/^\d{1,2}\.\d{1,2}\.\d{2,4}/.test(m[0]); } },
  { kind: "phone", re: /(?<![\d-])(?:\+?1[ .-]?)?\(?[2-9]\d{2}\)?[ .-]\d{3}[ .-]\d{4}(?!\d)/g },
  { kind: "date", re: /\b(?:\d{1,2}\.\d{1,2}\.(?:\d{4}|\d{2})|\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{2,4}|\d{1,2}\. (?:Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember)(?: \d{4})?|(?:January|February|March|April|May|June|July|August|September|October|November|December) \d{1,2}(?:, \d{4})?)(?!\d)/g },
  { kind: "amount", re: /(?:[€$£] ?\d[\d.,]*\d|[€$£] ?\d|\b\d[\d.,]*(?: ?(?:€|£|\$)| (?:EUR|Euro|USD|CHF|GBP)\b))/g },
  { kind: "company", re: /(?<![\p{L}\d])(?:\p{Lu}[\p{L}\d&.-]*|\d+\p{L}+)(?: (?:& |und |and )?\p{Lu}[\p{L}\d&.-]*){0,4} (?:GmbH(?: & Co\. ?KGa?A?)?|gGmbH|AG|SE|KG|OHG|GbR|UG(?: \(haftungsbeschränkt\))?|e\. ?V\.|e\. ?K\.|Inc\.?|Ltd\.?|LLC|Corp\.?|PLC|S\.A\.|B\.V\.|S\.r\.l\.)(?![\p{L}\d])/gu },
];

function people(text: string): Raw[] {
  const out: Raw[] = [];
  const add = (from: number, value: string) => out.push({ from, to: from + value.length, kind: "person", value });
  const trimEnd = (v: string) => {
    const w = v.split(" ");
    while (w.length && NOT_NAME.has(w[w.length - 1])) w.pop();
    return w.join(" ");
  };
  // After a title or salutation: "Frau Dr. Weber", "Mr. Smith", "Herrn Jan Peters"
  const title = new RegExp(`(?<![\\p{L}])(?:Herrn?|Frau|Fr\\.|Hr\\.|Mr\\.?|Mrs\\.?|Ms\\.?|Miss|Dr\\.|Prof\\.)(?: (?:Dr\\.|Prof\\.|med\\.|jur\\.|rer\\. nat\\.|Ing\\.))* ((?:${CAP} ){0,2}${SUR})`, "gu");
  for (let m; (m = title.exec(text)); ) {
    const words = m[1].split(" ");
    // German nouns are capitalised too: after a surname stop unless the first word is a first name.
    // An unknown word after it is taken as the surname, unless it looks like a noun: better one word too many than a name left over.
    const noun = words.length > 1 && (/(?:ung|heit|keit|schaft|tion|tät|nis|ing)$/.test(words[1]) || NOT_NAME.has(words[1]) || new RegExp(`(?:Herrn?|Frau) ${words[0]}(?! \\p{Lu})`, "u").test(text));
    const v = trimEnd(FIRST.has(words[0]) || !noun ? m[1] : words[0]);
    if (v && !NOT_NAME.has(v)) add(m.index + m[0].length - m[1].length, v);
  }
  // A known first name, with the surname if one follows.
  const first = new RegExp(`(?<![\\p{L}\\d@.])(${CAP})((?: \\p{Lu}\\.)?(?: ${SUR}){1,2})?(?![\\p{L}@])`, "gu");
  for (let m; (m = first.exec(text)); ) {
    if (!FIRST.has(m[1]) && !FIRST.has(m[1].split("-")[0])) {
      first.lastIndex = m.index + m[1].length;
      continue;
    }
    let rest = (m[2] ?? "").trim();
    const w = rest.split(" ");
    // "Anna Maria Schmidt" keeps three words, "Peter Müller Rechnung" only two.
    if (w.length > 1 && !FIRST.has(w[0]) && !/^\p{Lu}\.$/u.test(w[0]) && !new RegExp(`^${PARTICLE.replace(/ /g, "|")}`).test(w[0])) rest = w[0];
    const v = trimEnd([m[1], rest].filter(Boolean).join(" "));
    first.lastIndex = m.index + Math.max(m[1].length, v.length);
    if (v === m[1] && AMBIGUOUS.has(m[1])) {
      // "Hallo Max," is a person, "Max" in a sentence may not be.
      if (new Set(["Mai", "May", "June", "April", "August"]).has(m[1]) ? !/(?:Hallo|Hi|Hey|Liebe[r]?|Dear|Hello|Moin|Servus)\s+$/.test(text.slice(0, m.index)) : !/(?:Hallo|Hi|Hey|Liebe[r]?|Dear|Hello|Moin|Servus|(?<!\p{L})(?:an|mit|bei|für|von))\s+$/u.test(text.slice(0, m.index))) continue;
    }
    if (v) add(m.index, v);
  }
  // Salutation or sign-off with a name the list does not know.
  const greet = new RegExp(`(?:^|\\n)\\s*(?:Hallo|Hi|Hey|Liebe[r]?|Dear|Hello|Moin|Servus)[ ]+(${CAP}(?: ${SUR})?)(?=\\s*[,!\\n])`, "gu");
  const bye = new RegExp(`(?:Grüße|Grüßen|Gruß|Gruss|Grüsse|LG|VG|MfG|regards|Regards|wishes|Cheers|Sincerely|Danke|Thanks)[^\\n\\p{L}]*\\n\\s*(${CAP}(?: ${SUR}){0,2})(?=\\s*(?:\\n|$))`, "gu");
  for (const re of [greet, bye]) for (let m; (m = re.exec(text)); ) if (!m[1].split(" ").some((w) => NOT_NAME.has(w))) add(m.index + m[0].length - m[1].length, m[1]);
  // Forms and signatures: "Name: Nguyen Thi", "Kontoinhaber: Özdemir"
  const label = new RegExp(`(?<![\\p{L}])(?:(?:Vor|Nach|Familien|Geburts|Full |First |Last |Sur)?[Nn]ame|Ansprechpartner(?:in)?|Kontoinhaber(?:in)?|Patient(?:in)?|Mieter(?:in)?|Vermieter(?:in)?|Kunde|Kundin|Mitarbeiter(?:in)?|Unterzeichner(?:in)?|Contact|Account holder|Customer|Tenant|Employee)\\s*:[ \\t]*(${CAP}(?: ${SUR}){0,3})`, "gu");
  for (let m; (m = label.exec(text)); ) { const v = trimEnd(m[1]); if (v) add(m.index + m[0].length - m[1].length, v); }
  // Lists: "Schmidt, Anna"
  const list = new RegExp(`(?<=(?:^|[\\n;:\\t"])[ \\t]*)(${CAP}), (${CAP})(?![\\p{L}])`, "gu");
  for (let m; (m = list.exec(text)); ) if (FIRST.has(m[2]) && !NOT_NAME.has(m[1])) { add(m.index, m[1]); add(m.index + m[1].length + 2, m[2]); }
  // Capital letters, as in forms and on ID cards: "ANNA SCHMIDT", "HERR WEBER"
  const caps = /(?<![\p{L}\d])(\p{Lu}{2,}(?:-\p{Lu}{2,})?)((?: \p{Lu}\.)?(?: \p{Lu}{2,}(?:-\p{Lu}{2,})?){1,2})(?![\p{L}\d])/gu;
  const low = (w: string) => w.replace(/(\p{L})(\p{L}*)/gu, (_, a: string, b: string) => a + b.toLowerCase());
  for (let m; (m = caps.exec(text)); ) {
    if (/^(?:HERRN?|FRAU)$/.test(m[1])) add(m.index + m[1].length + 1, m[2].trim());
    else if (FIRST.has(low(m[1])) || FIRST.has(low(m[1].split("-")[0]))) add(m.index, m[0]);
  }
  return out;
}

const escRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const everywhere = (text: string, term: string, kind: Kind, exact = true): Raw[] => {
  const re = new RegExp(`(?<![\\p{L}\\d])${escRe(term).replace(/\\? /g, "\\s+")}(?![\\p{L}\\d])`, exact ? "gu" : "giu");
  return [...text.matchAll(re)].map((m) => ({ from: m.index, to: m.index + m[0].length, kind, value: m[0] }));
};

export function mask(source: string, o: { kinds: Kind[]; terms: string[]; keep: string[]; lang: Lang }): Masked {
  const { flat: text, pos } = flatten(source);
  const on = new Set(o.kinds);
  const keep = new Set(o.keep.map((k) => k.toLowerCase()));
  let raws: (Raw & { rank: number })[] = [];
  o.terms.filter((t) => t.trim()).forEach((t) => raws.push(...everywhere(text, t.trim(), "custom", false).map((r) => ({ ...r, rank: 0 }))));
  RULES.forEach((r, i) => {
    r.re.lastIndex = 0;
    for (let m; (m = r.re.exec(text)); ) {
      if (!m[0]) {
        r.re.lastIndex++;
        continue;
      }
      if (r.ok && !r.ok(m)) continue;
      const value = r.group ? m[r.group] : m[0];
      const from = r.group ? m.index + m[0].lastIndexOf(value) : m.index;
      raws.push({ from, to: from + value.length, kind: r.kind, value, rank: 1 + i });
    }
  });
  raws.push(...people(text).map((r) => ({ ...r, rank: 50 })));

  // Full names teach us their parts: "Müller" later in the text is the same person.
  const full = [...new Set(raws.filter((r) => r.kind === "person" && r.value.includes(" ")).map((r) => r.value))];
  const alone = [...new Set(raws.filter((r) => r.kind === "person" && !r.value.includes(" ")).map((r) => r.value))];
  const parts = new Map<string, { full: string; part: "first" | "last" }>();
  for (const f of full) {
    const w = f.split(" ");
    const last = w[w.length - 1];
    if (!parts.has(last)) parts.set(last, { full: f, part: "last" });
    if (!parts.has(w[0]) && !AMBIGUOUS.has(w[0])) parts.set(w[0], { full: f, part: "first" });
  }
  for (const n of new Set([...parts.keys(), ...alone, ...full])) {
    // The genitive s belongs to the text, not to the name: "Müllers Auto".
    raws.push(...everywhere(text, n, "person").map((r) => ({ ...r, rank: 60 })));
    if (n.length > 3) for (const m of text.matchAll(new RegExp(`(?<![\\p{L}\\d])${escRe(n)}(?=s(?![\\p{L}\\d]))`, "gu"))) raws.push({ from: m.index, to: m.index + n.length, kind: "person", value: n, rank: 61 });
    // The same name in capitals, and in file names: "schmidt_vertrag.pdf"
    if (n.length > 2) for (const m of text.matchAll(new RegExp(`(?<![\\p{L}\\d])(?:${escRe(n.toUpperCase())}(?![\\p{L}\\d])|${escRe(n.toLowerCase())}(?=[_.-][\\p{L}\\d])|(?<=[_-])${escRe(n.toLowerCase())}(?![\\p{L}\\d]))`, "gu"))) raws.push({ from: m.index, to: m.index + n.length, kind: "person", value: m[0], rank: 62 });
  }

  // What the person wants to keep also protects the parts inside it, but "Schmidt" does not uncover "Anna Schmidt".
  const kept = raws.filter((r) => keep.has(r.value.toLowerCase()));
  raws = raws.filter((r) => on.has(r.kind) && !kept.some((k) => r.from >= k.from && r.to <= k.to));
  // Findings that overlap become one, so that no piece of the longer one stays readable.
  raws.sort((a, b) => a.from - b.from || b.to - a.to);
  const taken: Raw[] = [];
  let best: (typeof raws)[number] | null = null;
  for (const r of raws) {
    const last = taken[taken.length - 1];
    if (!last || !best || r.from >= last.to) {
      taken.push({ ...r });
      best = r;
      continue;
    }
    const longer = r.to - r.from - (best.to - best.from);
    if (longer > 0 || (longer === 0 && r.rank < best.rank)) best = r;
    last.to = Math.max(last.to, r.to);
    last.kind = best.kind;
    last.value = text.slice(last.from, last.to);
  }

  const li = o.lang === "de" ? 1 : 0;
  const tags = new Map<string, string>();
  const n: Partial<Record<Kind, number>> = {};
  const next = (k: Kind) => {
    // A text that already holds "[PERSON_1]" keeps it, new placeholders count on.
    do n[k] = (n[k] ?? 0) + 1;
    while (source.includes(`${TAG[k][li]}_${n[k]}]`));
    return n[k];
  };
  // The same value always gets the same placeholder, whatever its spacing.
  const norm = (r: Raw) => `${r.kind}:${["phone", "iban", "card"].includes(r.kind) ? r.value.replace(/[^\dA-Z+]/gi, "").toUpperCase() : r.value.replace(/\s+/g, " ").toLowerCase()}`;
  const tagFor = (r: Raw): string => {
    const key = norm(r);
    const hit = tags.get(key);
    if (hit) return hit;
    let tag = "";
    const p = r.kind === "person" ? parts.get(r.value) : undefined;
    if (p && on.has("person")) {
      const base = tagFor({ ...r, value: p.full });
      tag = `${base}_${p.part === "last" ? ["LASTNAME", "NACHNAME"][li] : ["FIRSTNAME", "VORNAME"][li]}`;
      // Two people can share a first name; the first one wins, the value restores correctly either way.
    } else tag = `${TAG[r.kind][li]}_${next(r.kind)}`;
    tags.set(key, tag);
    return tag;
  };

  let out = "";
  let at = 0;
  const hits: Hit[] = [];
  const entries = new Map<string, Entry>();
  for (const r of taken) {
    const tag = tagFor(r);
    const from = pos[r.from], to = pos[r.to], value = source.slice(from, to);
    out += source.slice(at, from) + `[${tag}]`;
    at = to;
    hits.push({ from, to, kind: r.kind, value, tag });
    const e = entries.get(tag);
    if (e) e.count++;
    else entries.set(tag, { tag, kind: r.kind, value, count: 1 });
  }
  return { text: out + source.slice(at), hits, entries: [...entries.values()] };
}

export type Part = { text: string; tag?: string; known?: boolean };
/**
 * Put real values back. Chats like to change placeholders: missing brackets, escaped underscores,
 * other case. All of these still match.
 */
export function restore(reply: string, entries: Entry[]): { parts: Part[]; text: string; used: number; unknown: string[] } {
  const by = new Map(entries.map((e) => [e.tag, e]));
  const names = [...by.keys()].sort((a, b) => b.length - a.length);
  const flex = (t: string) => t.split("_").map(escRe).join("(?:\\\\?_|[ -])");
  const any = "\\p{Lu}{2,}\\\\?_\\d+(?:\\\\?_\\p{Lu}+)?";
  const alt = [...names.map(flex), any].join("|");
  const re = new RegExp(`\\\\?\\[\\s*(?:${alt})\\s*\\\\?\\]|(?<![\\p{L}\\d_[])(?:${names.map(flex).join("|") || "(?!)"})(?![\\p{L}\\d_])`, "giu");
  const parts: Part[] = [];
  const unknown = new Set<string>();
  const seen = new Set<string>();
  let at = 0;
  for (const m of reply.matchAll(re)) {
    const tag = m[0].replace(/[[\]\\]/g, "").trim().replace(/[ -]/g, "_").toUpperCase();
    const e = by.get(tag);
    if (m.index > at) parts.push({ text: reply.slice(at, m.index) });
    parts.push({ text: e?.value ?? m[0], tag, known: !!e });
    if (e) seen.add(tag);
    else unknown.add(tag);
    at = m.index + m[0].length;
  }
  if (at < reply.length) parts.push({ text: reply.slice(at) });
  return { parts, text: parts.map((p) => p.text).join(""), used: seen.size, unknown: [...unknown] };
}
