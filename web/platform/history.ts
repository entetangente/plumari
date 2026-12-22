/**
 * Undo/redo stack for one document. Typing is coalesced: changes with the same key
 * within 700 ms become one step, so ⌘Z undoes a word burst, not a single letter.
 */
export type History<S> = { past: S[]; future: S[]; at: number; key?: string };
const LIMIT = 200;
const WINDOW = 700;

export const emptyHistory = <S,>(): History<S> => ({ past: [], future: [], at: 0 });

export function record<S>(h: History<S>, prev: S, key: string | undefined, now: number): History<S> {
  const merge = key !== undefined && key === h.key && now - h.at < WINDOW;
  if (merge) return { ...h, future: [], at: now };
  const past = h.past.length >= LIMIT ? h.past.slice(1) : h.past.slice();
  past.push(prev);
  return { past, future: [], at: now, key };
}

export function undo<S>(h: History<S>, cur: S): [History<S>, S] | null {
  if (!h.past.length) return null;
  const prev = h.past[h.past.length - 1];
  return [{ past: h.past.slice(0, -1), future: [cur, ...h.future], at: 0 }, prev];
}

export function redo<S>(h: History<S>, cur: S): [History<S>, S] | null {
  if (!h.future.length) return null;
  const [next, ...rest] = h.future;
  return [{ past: [...h.past, cur], future: rest, at: 0 }, next];
}
