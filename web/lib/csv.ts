/** CSV as people really have it: any common separator, quoted fields, BOM, Windows line ends. */
export function detectSeparator(text: string) {
  // Count separators outside quotes in the first record.
  const n: Record<string, number> = { ";": 0, "\t": 0, ",": 0, "|": 0 };
  let q = false;
  for (const c of text) {
    if (c === '"') q = !q;
    else if (!q && (c === "\n" || c === "\r")) break;
    else if (!q && c in n) n[c]++;
  }
  return Object.entries(n).reduce((a, b) => (b[1] > a[1] ? b : a), [",", 0] as [string, number])[0];
}

export function parseCsv(input: string, sep?: string): string[][] {
  const text = input.replace(/^\uFEFF/, "").replace(/^\s*\n/, "");
  const s = sep ?? detectSeparator(text);
  const rows: string[][] = [];
  let row: string[] = [];
  let cur = "";
  let q = false;
  let i = 0;
  for (; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"' && cur === "") q = true;
    else if (c === s) { row.push(cur); cur = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cur);
      rows.push(row);
      row = [];
      cur = "";
    } else cur += c;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  return rows.filter((r) => r.some((x) => x !== ""));
}

export const csvCell = (v: string, sep: string) => (v.includes(sep) || /["\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
