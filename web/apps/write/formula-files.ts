/** A formula as a file: PNG with its real size for print, or SVG in black. */

/** Black instead of the colour of the page it was shown on, with a little room around it. */
export function pictureSvg(svg: string, fontPx = 16) {
  const [x, y, w, h] = (/viewBox="([^"]+)"/.exec(svg)?.[1] ?? "0 0 1000 1000").split(" ").map(Number);
  const pad = 120;
  const size = (n: number) => ((n / 1000) * fontPx).toFixed(2);
  return svg
    .replace(/ style="[^"]*"/, "")
    .replace(/ width="[^"]*"/, ` width="${size(w + 2 * pad)}"`)
    .replace(/ height="[^"]*"/, ` height="${size(h + 2 * pad)}"`)
    .replace(/viewBox="[^"]*"/, `viewBox="${x - pad} ${y - pad} ${w + 2 * pad} ${h + 2 * pad}"`)
    .replace(/currentColor/g, "#000");
}

/** 12 pt text at 600 dpi has 100 pixels per em. Long formulas get fewer, or the canvas would refuse. */
const EM = 100;
export async function png(svg: string): Promise<Blob> {
  const [, , w, h] = (/viewBox="([^"]+)"/.exec(svg)?.[1] ?? "0 0 1000 1000").split(" ").map(Number);
  const em = Math.max(8, Math.min(EM, 8000 / (Math.max(w, h) / 1000 + 1)));
  const img = new Image();
  const url = URL.createObjectURL(new Blob([pictureSvg(svg, em)], { type: "image/svg+xml" }));
  try {
    await new Promise((ok, no) => { img.onload = ok; img.onerror = no; img.src = url; });
    const c = document.createElement("canvas");
    c.width = Math.ceil(img.width);
    c.height = Math.ceil(img.height);
    const g = c.getContext("2d")!;
    // White, because black on nothing disappears in every dark window.
    g.fillStyle = "#fff";
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/png"));
    if (!blob) throw new Error("No picture");
    return withDpi(blob, (em / 12) * 72);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Writes the resolution into the PNG, so that programs show the formula in the size of 12 pt text. */
export async function withDpi(blob: Blob, dpi: number): Promise<Blob> {
  const b = new Uint8Array(await blob.arrayBuffer());
  const chunk = new Uint8Array(21);
  const v = new DataView(chunk.buffer);
  v.setUint32(0, 9);
  chunk.set([0x70, 0x48, 0x59, 0x73], 4);
  v.setUint32(8, Math.round(dpi / 0.0254));
  v.setUint32(12, Math.round(dpi / 0.0254));
  chunk[16] = 1;
  let crc = ~0;
  for (const x of chunk.subarray(4, 17)) {
    crc ^= x;
    for (let k = 0; k < 8; k++) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
  }
  v.setUint32(17, ~crc >>> 0);
  // Right after the header, which is always 33 bytes long.
  return new Blob([b.slice(0, 33), chunk, b.slice(33)], { type: "image/png" });
}

export async function copyPicture(svg: string): Promise<boolean> {
  try {
    // Safari only allows this when the promise is handed over within the click.
    await navigator.clipboard.write([new ClipboardItem({ "image/png": png(svg) })]);
    return true;
  } catch {
    return false;
  }
}
