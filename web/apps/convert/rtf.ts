import { join, picture, titleOf, trim, type Block, type Doc, type Note, type Run } from "./doc";
import { bareName, ConvertError } from "./formats";

/** Reads RTF: characters, paragraphs, headings, lists, tables and pictures. Everything else is passed over. */
type State = { b: boolean; i: boolean; u: boolean; x: boolean; v?: "sup" | "sub"; uc: number; skip: boolean; dest: string; hidden: boolean; page: string };
const SKIP = new Set("fonttbl colortbl stylesheet info header headerl headerr headerf footer footerl footerr footerf footnote annotation themedata datastore latentstyles listtable listoverridetable rsidtbl generator xmlnstbl fldinst nonshppict object objdata bkmkstart bkmkend pgdsctbl colorschememapping mmathPr filetbl revtbl".split(" "));
const CHARS: Record<string, string> = { tab: "\t", line: "\n", emdash: "—", endash: "–", bullet: "•", lquote: "‘", rquote: "’", ldblquote: "“", rdblquote: "”", emspace: "\u2003", enspace: "\u2002", "~": "\u00a0", _: "\u2011", "-": "" };

export function readRtf(b: Uint8Array, name: string): Doc {
  const src = new TextDecoder("latin1").decode(b);
  if (!src.startsWith("{\\rtf")) throw new ConvertError("read");
  const notes = new Set<Note>(), blocks: Block[] = [];
  // latin1 in browsers is windows-1252, which is what most files use.
  let cp = "windows-1252";
  const fonts = new Map<number, string>(), PAGES: Record<number, string> = { 238: "windows-1250", 204: "windows-1251", 161: "windows-1253", 162: "windows-1254", 177: "windows-1255", 178: "windows-1256", 186: "windows-1257", 128: "shift_jis", 129: "euc-kr", 134: "gbk", 136: "big5" };
  const heads = new Map<number, number>();
  let st: State = { b: false, i: false, u: false, x: false, uc: 1, skip: false, dest: "", hidden: false, page: "" };
  const stack: State[] = [];
  let runs: Run[] = [], mark = "", align = "", head = 0, depth = 0, inTable = false, row: Run[][] = [], rows: Run[][][] = [], cell: Run[] = [];
  let bytes: number[] = [], drop = 0, font = 0, hex: string[] = [], pic = { w: 0, h: 0, sx: 100, sy: 100 }, styleNo = -1, styleName = "";
  const put = (s: string) => {
    if (drop > 0) { const n = Math.min(drop, s.length); drop -= n; s = s.slice(n); }
    if (!s || st.hidden) return;
    if (st.dest === "stylesheet") { styleName += s; return; }
    if (st.skip) return;
    if (st.dest === "listtext") { mark += s; return; }
    if (st.dest === "pict") { hex.push(s.replace(/[^0-9a-f]/gi, "")); return; }
    runs.push({ s, ...(st.b ? { b: true } : {}), ...(st.i ? { i: true } : {}), ...(st.u ? { u: true } : {}), ...(st.x ? { x: true } : {}), ...(st.v ? { v: st.v } : {}) });
  };
  const flush = () => { if (bytes.length) { const t = new TextDecoder(st.page || cp).decode(new Uint8Array(bytes)); bytes = []; put(t); } };
  const endTable = () => {
    if (!rows.length) return;
    const n = Math.max(...rows.map((r) => r.length));
    blocks.push({ t: "table", rows: rows.map((r) => [...r, ...Array.from({ length: n - r.length }, () => [] as Run[])]), header: rows.length > 1 });
    rows = [];
  };
  const par = () => {
    const r = trim(runs);
    runs = [];
    if (inTable) { if (r.length) cell.push(...(cell.length ? [{ s: "\n" }] : []), ...r); mark = ""; return; }
    endTable();
    const m = mark.trim();
    mark = "";
    if (!r.length) return;
    if (head) blocks.push({ t: "h", level: Math.min(6, head), runs: r.map((x) => ({ ...x, b: undefined })) });
    else if (m) blocks.push({ t: "li", depth, ordered: /^[(]?[\divxa-z]+[.)]$/i.test(m), n: 0, runs: r });
    else blocks.push({ t: "p", runs: r, ...(align ? { align: align as "center" } : {}) });
  };
  const word = (w: string, n: number | null) => {
    const on = n !== 0;
    if (w === "ansicpg" && n) { try { new TextDecoder(`windows-${n}`); cp = `windows-${n}`; } catch {} return; }
    if (st.dest === "fonttbl") { if (w === "f") font = n ?? 0; if (w === "fcharset" && PAGES[n ?? 0]) fonts.set(font, PAGES[n ?? 0]); return; }
    if (st.dest === "stylesheet") { if (w === "s") { styleNo = n ?? 0; styleName = ""; } if (w === "outlinelevel" && styleNo >= 0) heads.set(styleNo, (n ?? 0) + 1); return; }
    if (st.dest === "pict") { if (w === "picwgoal") pic.w = (n ?? 0) / 20; if (w === "pichgoal") pic.h = (n ?? 0) / 20; if (w === "picscalex") pic.sx = n ?? 100; if (w === "picscaley") pic.sy = n ?? 100; }
    if (w === "uc") st.uc = n ?? 1;
    else if (w === "u" && n != null) { const c = n < 0 ? n + 65536 : n; if (c >= 32) put(String.fromCharCode(c)); drop = st.uc; }
    else if (st.skip) return;
    else if (w === "f") st.page = fonts.get(n ?? 0) ?? "";
    else if (w === "plain") Object.assign(st, { b: false, i: false, u: false, x: false, v: undefined, hidden: false });
    else if (w === "b") st.b = on;
    else if (w === "i") st.i = on;
    else if (w === "ul" || w === "uld" || w === "uldb") st.u = on;
    else if (w === "ulnone") st.u = false;
    else if (w === "strike") st.x = on;
    else if (w === "v") st.hidden = on;
    else if (w === "super") st.v = on ? "sup" : undefined;
    else if (w === "sub") st.v = on ? "sub" : undefined;
    else if (w === "nosupersub") st.v = undefined;
    else if (w === "pard") { align = ""; head = 0; depth = 0; inTable = false; }
    else if (w === "s") head = heads.get(n ?? 0) ?? 0;
    else if (w === "outlinelevel") head = (n ?? 0) + 1;
    else if (w === "ilvl") depth = Math.min(8, n ?? 0);
    else if (w === "intbl") inTable = true;
    else if (w === "qc") align = "center";
    else if (w === "qr") align = "right";
    else if (w === "qj") align = "justify";
    else if (w === "ql") align = "";
    else if (w === "par" || w === "sect") par();
    else if (w === "page") { par(); blocks.push({ t: "page" }); }
    else if (w === "cell") { inTable = true; par(); row.push(join(cell)); cell = []; }
    else if (w === "row") { if (row.length) rows.push(row); row = []; cell = []; }
    else if (Object.hasOwn(CHARS, w)) put(CHARS[w]);
  };
  for (let k = 0; k < src.length; k++) {
    const c = src[k];
    if (c === "{") { flush(); stack.push(st); st = { ...st }; if (src.startsWith("\\*", k + 1)) { const m = /^\\\*\s*\\([a-z]+)/i.exec(src.slice(k + 1, k + 40)); if (!m || !/^(shppict|pntext|listtext|fldrslt)$/.test(m[1])) st.skip = true; } }
    else if (c === "}") {
      flush();
      const was = st;
      st = stack.pop() ?? st;
      if (was.dest === "stylesheet" && styleNo >= 0) { const h = /^(?:heading|überschrift)\s*(\d)/i.exec(styleName.trim()); if (h) heads.set(styleNo, +h[1]); styleNo = -1; styleName = ""; }
      if (was.dest === "pict" && st.dest !== "pict" && !was.skip) {
        const data = new Uint8Array((hex.join("").match(/../g) ?? []).map((x) => parseInt(x, 16)));
        const img = data.length ? picture(data, (pic.w * pic.sx) / 100, (pic.h * pic.sy) / 100) : null;
        if (img) { par(); blocks.push({ t: "img", img }); } else notes.add("pictures");
        hex = [];
        pic = { w: 0, h: 0, sx: 100, sy: 100 };
      }
      drop = 0;
    } else if (c === "\\") {
      const m = /^\\(?:([a-z]+)(-?\d+)? ?|'([0-9a-f]{2})|([^a-z]))/i.exec(src.slice(k, k + 48));
      if (!m) continue;
      k += m[0].length - 1;
      if (m[3]) { if (drop > 0) drop--; else bytes.push(parseInt(m[3], 16)); continue; }
      flush();
      if (m[4]) { if (/[\\{}]/.test(m[4])) put(m[4]); else if (m[4] in CHARS) put(CHARS[m[4]]); else if (m[4] === "\n" || m[4] === "\r") par(); continue; }
      const w = m[1];
      if (w === "fonttbl" || w === "stylesheet") { st.dest = w; st.skip = true; }
      else if (w === "bin") k += Number(m[2] ?? 0);
      else if (SKIP.has(w)) { if (w === "object") notes.add("pictures"); st.skip = true; }
      else if (w === "pict") { st.dest = "pict"; hex = []; }
      else if (w === "listtext" || w === "pntext") st.dest = "listtext";
      else word(w, m[2] == null ? null : Number(m[2]));
    } else if (c === "\r" || c === "\n") continue;
    else {
      flush();
      // Whole stretches at once: a picture is millions of characters.
      let end = k + 1;
      while (end < src.length && !/[{}\\\r\n]/.test(src[end])) end++;
      put(src.slice(k, end));
      k = end - 1;
    }
  }
  flush();
  inTable = false;
  par();
  endTable();
  return { title: titleOf(blocks, bareName(name)), blocks, notes };
}
