/** Left edge, baseline from the bottom of the page, width, font size (all in points) and text. */
export type Cell = { x: number; y: number; w: number; h: number; t: string };
/** A printed line; cells are the pieces with clear gaps between them. */
export type Line = Cell[];

type Content = { items: unknown[] };
type Item = { str: string; width: number; height: number; transform: number[] };

/** Text pieces of a page put back into printed lines, top to bottom; a wide gap starts a new cell. */
export function linesOf(content: Content): Line[] {
  const items = (content.items as Item[]).filter((i) => typeof i.str === "string" && i.str.trim()).map((i) => ({ t: i.str, x: i.transform[4], y: i.transform[5], w: i.width, h: Math.abs(i.transform[3]) || Math.abs(i.transform[1]) || i.height || 8, turned: Math.abs(i.transform[1]) > Math.abs(i.transform[0]) }));
  const rows: { y: number; h: number; items: typeof items }[] = [];
  for (const i of items.filter((x) => !x.turned).sort((a, b) => b.y - a.y || a.x - b.x)) {
    const row = rows.findLast((r) => Math.abs(r.y - i.y) < Math.min(r.h, i.h) * 0.45);
    if (row) row.items.push(i);
    else rows.push({ y: i.y, h: i.h, items: [i] });
  }
  return rows.map((r) => {
    const cells: Line = [];
    for (const i of r.items.sort((a, b) => a.x - b.x)) {
      const last = cells.at(-1);
      const gap = last ? i.x - (last.x + last.w) : 0;
      if (last && gap < Math.max(i.h * 0.9, 5)) {
        last.t += (gap > i.h * 0.2 && !/\s$/.test(last.t) && !/^\s/.test(i.t) ? " " : "") + i.t;
        last.w = Math.max(last.w, i.x + i.w - last.x);
      } else cells.push({ x: i.x, y: i.y, w: i.w, h: i.h, t: i.t });
    }
    return cells;
  });
}
