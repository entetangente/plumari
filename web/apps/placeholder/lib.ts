/** Placeholder app logic: filler text, realistic made-up records, and placeholder images. Seeded, so a shared link shows the same data. */
export function rng(seed: number) {
  let a = seed >>> 0 || 1;
  return () => {
    // mulberry32
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
type R = () => number;
const pick = <T,>(r: R, a: readonly T[]) => a[Math.floor(r() * a.length)];
const int = (r: R, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));

const LOREM = "lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua enim ad minim veniam quis nostrud exercitation ullamco laboris nisi aliquip ex ea commodo consequat duis aute irure in reprehenderit voluptate velit esse cillum fugiat nulla pariatur excepteur sint occaecat cupidatat non proident sunt culpa qui officia deserunt mollit anim id est laborum".split(" ");
// German filler that reads like real text, useful to check umlauts, ß and long compound words in a layout.
const BLIND = "der die das und mit einer kleinen feder schreibt man große geschichten über straßen wälder flüsse häuser grüße aus köln münchen hamburg bürgersteig fußgängerzone donaudampfschifffahrt rücksicht übermut ärger öfter schön müde früh spät heute morgen gestern wieder einmal ganz nah weit weg zwischen hinter vor neben über unter".split(" ");
export type TextKind = "lorem" | "blind";
export type TextUnit = "p" | "s" | "w";
export function filler(seed: number, kind: TextKind, unit: TextUnit, n: number, start: boolean, html: boolean) {
  const r = rng(seed);
  const W = kind === "lorem" ? LOREM : BLIND;
  const sentence = () => {
    const ws = Array.from({ length: int(r, 7, 16) }, () => pick(r, W));
    if (r() < 0.3) ws[int(r, 2, ws.length - 2)] += ",";
    return ws.join(" ").replace(/^./, (c) => c.toUpperCase()) + ".";
  };
  const para = () => Array.from({ length: int(r, 3, 6) }, sentence).join(" ");
  let out: string[];
  if (unit === "w") out = [Array.from({ length: n }, () => pick(r, W)).join(" ").replace(/^./, (c) => c.toUpperCase())];
  else if (unit === "s") out = [Array.from({ length: n }, sentence).join(" ")];
  else out = Array.from({ length: n }, para);
  if (start && kind === "lorem") out[0] = out[0].replace(/^\S+\s\S+/, "Lorem ipsum");
  return html ? out.map((p) => `<p>${p}</p>`).join("\n") : out.join("\n\n");
}

/* Records ------------------------------------------------------------------ */
const FIRST_DE = ["Anna", "Ben", "Clara", "David", "Emma", "Felix", "Greta", "Hannah", "Ilias", "Jonas", "Karla", "Leon", "Mia", "Noah", "Ole", "Paula", "Quentin", "Rosa", "Samuel", "Tilda", "Umut", "Vera", "Yusuf", "Zoe", "Mehmet", "Lena", "Finn", "Sophie", "Elif", "Lukas"];
const LAST_DE = ["Müller", "Schmidt", "Schneider", "Fischer", "Weber", "Meyer", "Wagner", "Becker", "Schulz", "Hoffmann", "Koch", "Richter", "Klein", "Wolf", "Schröder", "Neumann", "Schwarz", "Braun", "Zimmermann", "Krüger", "Hartmann", "Yılmaz", "Nowak", "Lange", "Weiß", "Jäger", "Peters", "Ößwald"];
const FIRST_EN = ["Olivia", "Liam", "Amelia", "Noah", "Isla", "Oliver", "Ava", "Elijah", "Mia", "James", "Sofia", "Lucas", "Grace", "Henry", "Chloe", "Leo", "Priya", "Mateo", "Aisha", "Ethan"];
const LAST_EN = ["Smith", "Jones", "Taylor", "Brown", "Williams", "Wilson", "Johnson", "Davies", "Patel", "Wright", "Walker", "Evans", "Thomas", "Roberts", "Green", "Hall", "O'Brien", "Nguyen", "Clarke", "Lewis"];
const STREETS = ["Hauptstraße", "Schulstraße", "Gartenweg", "Bahnhofstraße", "Lindenallee", "Am Markt", "Bergstraße", "Kirchplatz", "Mühlenweg", "Rosenstraße", "Birkenweg", "Goethestraße"];
const CITIES: [string, string][] = [["10115", "Berlin"], ["20095", "Hamburg"], ["80331", "München"], ["50667", "Köln"], ["60311", "Frankfurt am Main"], ["70173", "Stuttgart"], ["40213", "Düsseldorf"], ["04109", "Leipzig"], ["28195", "Bremen"], ["01067", "Dresden"], ["90402", "Nürnberg"], ["30159", "Hannover"], ["48143", "Münster"], ["79098", "Freiburg"]];
const COMPANIES = ["Feder & Faden GmbH", "Nordlicht Studio", "Brückner Logistik AG", "Kleinkram KG", "Morgenrot Medien", "Grünzeug e. V.", "Taler & Co.", "Werkbank Software GmbH"];
const JOBS = { de: ["Designerin", "Entwickler", "Projektleiterin", "Buchhalter", "Lehrerin", "Pflegefachkraft", "Tischler", "Ärztin"], en: ["Designer", "Developer", "Project lead", "Accountant", "Teacher", "Nurse", "Carpenter", "Doctor"] };

export const FIELDS = ["id", "first", "last", "email", "phone", "street", "zip", "city", "birthday", "iban", "company", "job", "amount", "date", "uuid", "active"] as const;
export type Field = (typeof FIELDS)[number];

const translit = (s: string) => s.toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss").replace(/ı/g, "i").replace(/[^a-z0-9]/g, "");
/** German IBAN with a correct check number. Real bank codes start with 1 to 8 (the clearing areas), so an account at 90000000 cannot exist. */
export function iban(r: R) {
  const bban = "90000000" + String(int(r, 0, 9999999999)).padStart(10, "0");
  const num = BigInt(bban + "131400"); // D=13 E=14 00
  const check = String(98n - (num % 97n)).padStart(2, "0");
  return `DE${check}${bban}`.replace(/(.{4})/g, "$1 ").trim();
}
export function records(seed: number, n: number, fields: Field[], lang: "de" | "en") {
  const r = rng(seed);
  const rows: Record<string, string | number | boolean>[] = [];
  for (let i = 0; i < n; i++) {
    const first = pick(r, lang === "de" ? FIRST_DE : FIRST_EN), last = pick(r, lang === "de" ? LAST_DE : LAST_EN);
    const [zip, city] = pick(r, CITIES);
    const born = new Date(Date.UTC(int(r, 1950, 2006), int(r, 0, 11), int(r, 1, 28)));
    const when = new Date(Date.UTC(2026, int(r, 0, 11), int(r, 1, 28)));
    const all: Record<Field, string | number | boolean> = {
      id: i + 1,
      first, last,
      // example.com/.org/.net are reserved for documentation and never deliver mail (RFC 2606).
      email: `${translit(first)}.${translit(last)}@${pick(r, ["example.com", "example.org", "example.net"])}`,
      // Numbers kept free for films and examples, by the Bundesnetzagentur and by Ofcom.
      phone: lang === "de" ? `+49 30 23125${String(int(r, 0, 999)).padStart(3, "0")}` : `+44 20 7946 0${int(r, 100, 999)}`,
      street: `${pick(r, STREETS)} ${int(r, 1, 120)}`,
      zip, city,
      birthday: born.toISOString().slice(0, 10),
      iban: iban(r),
      company: pick(r, COMPANIES),
      job: pick(r, JOBS[lang]),
      amount: Math.round(r() * 250000) / 100,
      date: when.toISOString().slice(0, 10),
      uuid: "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => { const v = Math.floor(r() * 16); return (c === "x" ? v : (v & 3) | 8).toString(16); }),
      active: r() < 0.7,
    };
    rows.push(Object.fromEntries(fields.map((f) => [f, all[f]])));
  }
  return rows;
}

export type DataFmt = "csv" | "json" | "sql" | "md";
export function serialize(rows: Record<string, string | number | boolean>[], fmt: DataFmt, lang: "de" | "en", table = "people") {
  if (!rows.length) return "";
  const cols = Object.keys(rows[0]);
  const sep = lang === "de" ? ";" : ",";
  const cell = (v: unknown) => {
    const s = typeof v === "number" && lang === "de" ? String(v).replace(".", ",") : String(v);
    return s.includes(sep) || /["\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  switch (fmt) {
    case "csv": return [cols.join(sep), ...rows.map((r) => cols.map((c) => cell(r[c])).join(sep))].join("\n");
    case "json": return JSON.stringify(rows, null, 2);
    case "md": return [`| ${cols.join(" | ")} |`, `| ${cols.map(() => "---").join(" | ")} |`, ...rows.map((r) => `| ${cols.map((c) => String(r[c]).replace(/\|/g, "\\|")).join(" | ")} |`)].join("\n");
    case "sql": return `INSERT INTO ${table} (${cols.join(", ")}) VALUES\n${rows.map((r) => `  (${cols.map((c) => (typeof r[c] === "string" ? `'${String(r[c]).replace(/'/g, "''")}'` : String(r[c]).toUpperCase())).join(", ")})`).join(",\n")};`;
  }
}

/* Images ------------------------------------------------------------------- */
export function placeholderSvg(w: number, h: number, bg: string, fg: string, label: string) {
  const fs = Math.max(10, Math.round(Math.min(w, h) / 8));
  const esc = label.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="100%" height="100%" fill="${bg}"/><path d="M0 0L${w} ${h}M${w} 0L0 ${h}" stroke="${fg}" stroke-opacity=".15" stroke-width="${Math.max(1, Math.round(fs / 12))}"/><text x="50%" y="50%" fill="${fg}" font-family="system-ui,sans-serif" font-size="${fs}" font-weight="600" text-anchor="middle" dominant-baseline="central">${esc}</text></svg>`;
}
