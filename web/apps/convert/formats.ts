/** What plumari can turn into what. A format is only offered where the result is worth having. */
export type Kind = "image" | "motion" | "video" | "audio" | "doc" | "pdf" | "slides" | "table" | "data" | "subs";
export type Target = keyof typeof MIME;

export const MIME = {
  jpg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif", tiff: "image/tiff", bmp: "image/bmp", ico: "image/x-icon",
  mp4: "video/mp4", webm: "video/webm", mov: "video/quicktime", mkv: "video/x-matroska",
  mp3: "audio/mpeg", wav: "audio/wav", m4a: "audio/mp4", flac: "audio/flac", ogg: "audio/ogg", aiff: "audio/aiff",
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  odt: "application/vnd.oasis.opendocument.text",
  rtf: "application/rtf", epub: "application/epub+zip", html: "text/html", md: "text/markdown", txt: "text/plain",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ods: "application/vnd.oasis.opendocument.spreadsheet",
  csv: "text/csv", tsv: "text/tab-separated-values", json: "application/json", xml: "application/xml", yaml: "application/yaml", toml: "application/toml",
  srt: "application/x-subrip", vtt: "text/vtt",
} as const;

export const LABEL: Record<Target, string> = {
  jpg: "JPG", png: "PNG", webp: "WebP", gif: "GIF", tiff: "TIFF", bmp: "BMP", ico: "ICO", mp4: "MP4", webm: "WebM", mov: "MOV", mkv: "MKV", mp3: "MP3", wav: "WAV", m4a: "M4A", flac: "FLAC", ogg: "OGG", aiff: "AIFF",
  pdf: "PDF", docx: "Word", odt: "ODT", rtf: "RTF", epub: "EPUB", html: "HTML", md: "Markdown", txt: "Text", xlsx: "Excel", ods: "ODS", csv: "CSV", tsv: "TSV", json: "JSON", xml: "XML", yaml: "YAML", toml: "TOML", srt: "SRT", vtt: "VTT",
};

const SOUND: Target[] = ["mp3", "wav", "m4a", "flac", "ogg", "aiff"];
const PICTURE: Target[] = ["jpg", "png", "webp", "pdf", "gif", "tiff", "bmp", "ico"];
/** The first ones are shown at once, the others behind "more". The first that is not the format itself is the suggestion. */
export const TARGETS: Record<Kind, Target[]> = {
  image: PICTURE,
  motion: ["mp4", "webm", ...PICTURE.filter((x) => x !== "gif")],
  video: ["mp4", "mp3", "gif", "webm", "mov", "mkv", ...SOUND.filter((x) => x !== "mp3")],
  audio: SOUND,
  doc: ["pdf", "docx", "txt", "md", "html", "odt", "rtf", "epub"],
  pdf: ["docx", "jpg", "txt", "png", "md", "html", "odt", "rtf", "epub"],
  slides: ["docx", "txt", "md"],
  table: ["xlsx", "csv", "pdf", "json", "docx", "html", "md", "ods", "tsv", "xml", "yaml"],
  data: ["json", "yaml", "xml", "csv", "xlsx", "toml"],
  subs: ["srt", "vtt", "txt"],
};

const EXT: Record<string, [Kind, Target?]> = {
  jpg: ["image", "jpg"], jpeg: ["image", "jpg"], jpe: ["image", "jpg"], jfif: ["image"], png: ["image", "png"], webp: ["image", "webp"], gif: ["image", "gif"], bmp: ["image", "bmp"], dib: ["image"], ico: ["image", "ico"], avif: ["image"], svg: ["image"], heic: ["image"], heif: ["image"], hif: ["image"], tif: ["image", "tiff"], tiff: ["image", "tiff"], psd: ["image"], tga: ["image"], pcx: ["image"], jp2: ["image"], j2k: ["image"], jpf: ["image"], dds: ["image"], ppm: ["image"], pgm: ["image"], pbm: ["image"], pam: ["image"],
  mp4: ["video", "mp4"], m4v: ["video"], mov: ["video", "mov"], qt: ["video"], webm: ["video", "webm"], mkv: ["video", "mkv"], avi: ["video"], divx: ["video"], wmv: ["video"], asf: ["video"], flv: ["video"], f4v: ["video"], mpg: ["video"], mpeg: ["video"], mpe: ["video"], vob: ["video"], m2v: ["video"], mts: ["video"], m2ts: ["video"], "3gp": ["video"], "3g2": ["video"], rm: ["video"], rmvb: ["video"], dv: ["video"], ogv: ["video"],
  mp3: ["audio", "mp3"], wav: ["audio", "wav"], wave: ["audio", "wav"], m4a: ["audio", "m4a"], m4b: ["audio"], m4r: ["audio"], aac: ["audio"], flac: ["audio", "flac"], ogg: ["audio", "ogg"], oga: ["audio"], opus: ["audio"], wma: ["audio"], aif: ["audio", "aiff"], aiff: ["audio", "aiff"], aifc: ["audio"], amr: ["audio"], ac3: ["audio"], mp2: ["audio"], au: ["audio"], snd: ["audio"], caf: ["audio"], ape: ["audio"], wv: ["audio"], tta: ["audio"], ra: ["audio"], mka: ["audio"], weba: ["audio"],
  pdf: ["pdf", "pdf"], docx: ["doc", "docx"], docm: ["doc"], dotx: ["doc"], odt: ["doc", "odt"], ott: ["doc"], rtf: ["doc", "rtf"], html: ["doc", "html"], htm: ["doc", "html"], xhtml: ["doc"], md: ["doc", "md"], markdown: ["doc", "md"], txt: ["doc", "txt"], text: ["doc", "txt"], log: ["doc", "txt"], epub: ["doc", "epub"],
  pptx: ["slides"], ppsx: ["slides"], potx: ["slides"], pptm: ["slides"],
  xlsx: ["table", "xlsx"], xlsm: ["table"], ods: ["table", "ods"], csv: ["table", "csv"], tsv: ["table", "tsv"], tab: ["table", "tsv"],
  json: ["data", "json"], geojson: ["data"], yaml: ["data", "yaml"], yml: ["data", "yaml"], xml: ["data", "xml"], toml: ["data", "toml"],
  srt: ["subs", "srt"], vtt: ["subs", "vtt"],
};
/** The kind behind an ending, and the target it already is. */
export const extKind = (ext: string) => (Object.hasOwn(EXT, ext) ? EXT[ext] : undefined);
/** Formats that are known, but closed or without a free reader. The person hears what to do instead. */
export const OLD_OFFICE = /^(doc|dot|xls|xlt|ppt|pps|pages|numbers|key|wps|pub)$/;

export const extOf = (name: string) => (/\.([a-z0-9]{1,9})$/i.exec(name)?.[1] ?? "").toLowerCase();
export const bareName = (name: string) => name.replace(/\.[a-z0-9]{1,9}$/i, "") || name || "plumari";

const has = (b: Uint8Array, s: string, at = 0) => [...s].every((c, i) => b[at + i] === c.charCodeAt(0));
/** The first bytes tell more than a name, which may be missing or wrong. */
function sniff(b: Uint8Array): string {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpg";
  if (has(b, "\x89PNG")) return "png";
  if (has(b, "GIF8")) return "gif";
  if (has(b, "RIFF")) return has(b, "WEBP", 8) ? "webp" : has(b, "AVI ", 8) ? "avi" : has(b, "WAVE", 8) ? "wav" : "";
  if (has(b, "%PDF")) return "pdf";
  if (has(b, "II*\0") || has(b, "MM\0*")) return "tif";
  if (has(b, "8BPS")) return "psd";
  if (has(b, "ftyp", 4)) return has(b, "avif", 8) || has(b, "avis", 8) ? "avif" : /^(hei[cxms]|hev[cxms]|mif1|msf1)$/.test(String.fromCharCode(...b.subarray(8, 12))) ? "heic" : has(b, "M4A", 8) || has(b, "M4B", 8) ? "m4a" : has(b, "qt", 8) ? "mov" : "mp4";
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return "mkv";
  if (has(b, "fLaC")) return "flac";
  if (has(b, "OggS")) return "ogg";
  if (has(b, "ID3")) return "mp3";
  if (has(b, "FORM") && (has(b, "AIFF", 8) || has(b, "AIFC", 8))) return "aiff";
  if (has(b, "FLV")) return "flv";
  if (has(b, "{\\rtf")) return "rtf";
  return "";
}

export type Known = { kind: Kind; ext: string; /** the target that would change nothing */ same?: Target };
export async function recognise(blob: Blob, name: string): Promise<Known | null> {
  const b = new Uint8Array(await blob.slice(0, 64).arrayBuffer());
  let ext = extOf(name);
  const seen = sniff(b);
  // A photo named .jpg that is really HEIC, a video without an ending.
  if (seen && (!EXT[ext] || (EXT[seen][0] === "image" && EXT[ext][0] === "image" && EXT[seen][1] !== EXT[ext][1]))) ext = seen;
  // MPEG transport streams start with 0x47, TypeScript does not.
  if (ext === "ts") ext = b[0] === 0x47 ? "mts" : "";
  const k = Object.hasOwn(EXT, ext) ? EXT[ext] : null;
  if (!k) return null;
  if (ext === "gif" && (await moves(blob))) return { kind: "motion", ext, same: "gif" };
  return { kind: k[0], ext, same: k[1] };
}

/** More than one picture in a GIF. */
export async function moves(blob: Blob) {
  const b = new Uint8Array(await blob.arrayBuffer());
  let n = 0;
  for (let i = 13; i < b.length - 8 && n < 2; i++) if (b[i] === 0x21 && b[i + 1] === 0xf9 && b[i + 2] === 4 && b[i + 7] === 0) n++;
  return n > 1;
}

/** Formats that lose something, so the person may choose how much. */
export const LOSSY = new Set<Target>(["jpg", "webp", "mp4", "webm", "mov", "mkv", "mp3", "m4a", "ogg"]);
export type Quality = "high" | "medium" | "low";
export const QUALITIES: Quality[] = ["high", "medium", "low"];
export const isTarget = (x: unknown): x is Target => typeof x === "string" && Object.hasOwn(MIME, x);
export const isKind = (x: unknown): x is Kind => typeof x === "string" && Object.hasOwn(TARGETS, x);

/** Extensions the reader for old formats and iPhone pictures adds to what a browser knows. */
export const KNOWN_EXT = Object.keys(EXT);

export type Note = "frame" | "page" | "sheet" | "plain" | "signs" | "pictures" | "formulas" | "slides" | "clip" | "layout" | "empty" | "hevc";
export type Why = "read" | "write" | "hevc" | "locked" | "scan" | "large" | "script" | "shape" | "canceled" | "other";
export class ConvertError extends Error {
  constructor(public why: Why) {
    super(why);
  }
}
export type Made = { name: string; blob: Blob };
export type Done = { files: Made[]; notes: Note[] };
export type Work = { blob: Blob; name: string; known: Known; to: Target; quality: Quality; lang: "de" | "en"; onProgress: (p: number) => void; /** called with the way to stop */ onStop: (stop: () => void) => void };
