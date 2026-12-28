import type { Ask, OldInfo, Piece, Pixels } from "./worker";

/** The page's side of the reader. A new worker per file, so that a broken file cannot disturb the next one. */
export function reader() {
  const w = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
  const open = new Map<number, { yes: (v: unknown) => void; no: (e: Error) => void }>();
  let id = 0, dead: Error | null = null;
  const fail = (e: Error) => {
    dead = e;
    for (const p of open.values()) p.no(e);
    open.clear();
  };
  w.onmessage = (e: MessageEvent<{ id: number; ok?: unknown; error?: string }>) => {
    const p = open.get(e.data.id);
    open.delete(e.data.id);
    if (e.data.error) p?.no(new Error(e.data.error));
    else p?.yes(e.data.ok);
  };
  w.onerror = () => fail(new Error("engine"));
  const ask = <T>(a: Ask) => new Promise<T>((yes, no) => (dead ? no(dead) : (open.set(++id, { yes: yes as (v: unknown) => void, no }), w.postMessage({ id, ask: a }))));
  return {
    open: (blob: Blob) => ask<OldInfo>({ op: "open", blob }),
    want: (x: { video: boolean; audio: boolean; w: number; h: number; rate: number }) => ask<true>({ op: "want", ...x }),
    next: () => ask<Piece[]>({ op: "next" }),
    picture: (codec: string, blob: Blob) => ask<Pixels>({ op: "picture", codec, blob }),
    heic: (blob: Blob) => ask<Pixels>({ op: "heic", blob }),
    close: () => {
      fail(new Error("closed"));
      w.terminate();
    },
  };
}
