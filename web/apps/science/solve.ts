import { names, read, solve, work, type Node } from "./expr";
import { equation, type Formula } from "./formulas";
import { fromSI, parseUnit, toSI, type Unit } from "./units";

const units = new Map<string, Unit>();
export const unitOf = (text: string): Unit => {
  let u = units.get(text);
  if (!u) {
    const got = parseUnit(text);
    if (!got) throw new Error(`Unknown unit ${text}`);
    units.set(text, (u = got));
  }
  return u;
};

const ways = new Map<string, Node | null>();
/** The formula solved for one letter, or null when that letter has to be given. */
export function wayTo(f: Formula, x: string): Node | null {
  const key = `${f.id} ${x}`;
  let w = ways.get(key);
  if (w === undefined) {
    const { left, right } = equation(f);
    if (f.given?.includes(x)) w = null;
    else if (f.solved?.[x]) w = read(f.solved[x], { words: true }).node;
    else if (left.k === "var" && left.n === x && !names(right).includes(x)) w = right;
    else w = solve(left, right, x);
    ways.set(key, w);
  }
  return w;
}

/** One value from the others. Values come and go in the units given with them; angles are in radians inside. */
export function find(f: Formula, x: string, given: Record<string, { v: number; unit: string }>, unit: string): number {
  const way = wayTo(f, x);
  if (!way) return NaN;
  const env: Record<string, number> = {};
  for (const [n, [v, u]] of Object.entries(f.fixed ?? {})) env[n] = toSI(v, unitOf(u));
  for (const [n, g] of Object.entries(given)) if (n !== x) env[n] = toSI(g.v, unitOf(g.unit));
  const v = work(way, env);
  return Number.isFinite(v) ? fromSI(v, unitOf(unit)) : NaN;
}
