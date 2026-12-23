"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { conform } from "./conform";
import { idb, idbAvailable, notify, onRemote } from "./idb";
import { readPref, removePrefs, writePref } from "./prefs";
import { emptyHistory, record, redo as hRedo, undo as hUndo, type History } from "./history";
import { clearShareHash, readShareHash } from "./share";

/**
 * Documents of one app: several open tabs, each with its own state and undo history.
 * With autosave on (default, off for sensitive apps) they live in IndexedDB on this device.
 */
/** A named snapshot inside a document ("Stand"), kept with the document. */
export type Version<S> = { id: string; name: string; at: number; state: S };
export type Doc<S> = { id: string; app: string; n: number; title?: string; state: S; created: number; updated: number; versions?: Version<S>[] };
export type ShareKind = false | "doc" | "settings";
export type DocsSnapshot<S> = { docs: Doc<S>[]; active: Doc<S>; canUndo: boolean; canRedo: boolean; autosave: boolean; ready: boolean; fromShare: ShareKind; /** the last write to this device failed (storage full or blocked) */ saveFailed: boolean; canReopen: boolean };
const MAX_VERSIONS = 30;
export type DocsOptions<S> = { initial: () => S; sensitive?: boolean; migrate?: (s: unknown) => S };

/**
 * "My default for new documents": the setup part of the state (the same part a settings link
 * carries), saved per app in the profile. Values a caller set on purpose are left alone.
 */
export const defaultKey = (app: string) => `default:${app}`;
function withDefaults<S>(app: string, state: S, plain: S = state): S {
  const own = readPref<Record<string, unknown> | null>(defaultKey(app), null);
  if (!own || typeof own !== "object" || !state || typeof state !== "object") return state;
  const s = state as Record<string, unknown>;
  const p = plain as Record<string, unknown>;
  // The page someone opened decides the mode, not the saved default.
  const use = Object.entries(own).filter(([k]) => k !== "mode" && k in s && JSON.stringify(s[k]) === JSON.stringify(p[k]));
  return use.length ? ({ ...s, ...Object.fromEntries(use) } as S) : state;
}

const uid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

const holdsFiles = (v: unknown): boolean => v instanceof Blob || (!!v && typeof v === "object" && Object.values(v).some(holdsFiles));

export class DocStore<S> {
  private opts: DocsOptions<S>;
  /** a new document without the person's own defaults */
  private plain: () => S;
  private docs: Doc<S>[];
  private activeId: string;
  private hist = new Map<string, History<S>>();
  private dirty = new Set<string>();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private subs = new Set<() => void>();
  private snap: DocsSnapshot<S>;
  private autosave: boolean;
  private ready = false;
  private fromShare: ShareKind = false;
  private saveFailed = false;
  private closed: { doc: Doc<S>; at: number; hist?: History<S> }[] = [];
  /** ids known to be in IndexedDB, to tell "deleted in another tab" from "not saved yet" */
  private stored = new Set<string>();

  constructor(
    readonly app: string,
    opts: DocsOptions<S>,
  ) {
    this.plain = opts.initial;
    this.opts = { ...opts, initial: () => withDefaults(app, opts.initial()) };
    const first: Doc<S> = { id: `${app}:draft`, app, n: 1, state: this.opts.initial(), created: 0, updated: 0 };
    this.docs = [first];
    this.activeId = first.id;
    this.autosave = !opts.sensitive;
    this.snap = this.build();
  }

  subscribe = (f: () => void) => {
    this.subs.add(f);
    return () => this.subs.delete(f);
  };
  get = () => this.snap;

  private build(): DocsSnapshot<S> {
    const active = this.docs.find((d) => d.id === this.activeId) ?? this.docs[0];
    const h = this.hist.get(active.id);
    return { docs: this.docs, active, canUndo: !!h?.past.length, canRedo: !!h?.future.length, autosave: this.autosave, ready: this.ready, fromShare: this.fromShare, saveFailed: this.saveFailed, canReopen: this.closed.length > 0 };
  }
  private emit() {
    this.snap = this.build();
    this.subs.forEach((f) => f());
  }

  /** State from storage, a link or a backup: bring it up to date, then make sure it has the right shape. */
  private clean(state: unknown): S {
    return conform(this.opts.initial(), this.opts.migrate ? this.opts.migrate(state) : state);
  }

  private cleanDoc(d: Doc<S>): Doc<S> {
    const versions = Array.isArray(d.versions) ? d.versions.filter((v) => v && typeof v.id === "string" && typeof v.name === "string").map((v) => ({ ...v, state: this.clean(v.state) })) : undefined;
    return { ...d, state: this.clean(d.state), versions };
  }

  /** Load stored documents and a shared link, if any. Returns a cleanup. */
  start() {
    let live = true;
    this.autosave = readPref(`autosave:${this.app}`, !this.opts.sensitive);
    const shared = readShareHash(this.app);
    (async () => {
      const stored = await this.load().catch(() => []);
      if (!live) return;
      if (stored.length) {
        // Anything typed while the documents were loading is kept as its own document.
        const typed = this.docs.filter((d) => this.dirty.has(d.id));
        this.docs = stored;
        const last = readPref<string>(`active:${this.app}`, "");
        this.activeId = this.docs.some((d) => d.id === last) ? last : this.docs[0].id;
        this.dirty.clear();
        for (const d of typed) this.add(d.state, d.title);
      }
      if (shared != null) this.openShared(shared);
      this.ready = true;
      this.emit();
    })();
    const onHash = () => {
      const s = readShareHash(this.app);
      if (s == null) return;
      this.openShared(s);
      this.emit();
    };
    // Closing the browser tab must not lose the last keystrokes.
    const onHide = () => document.visibilityState === "hidden" && this.flush();
    const onLeave = () => {
      this.keepUnsaved();
      this.flush();
    };
    window.addEventListener("hashchange", onHash);
    window.addEventListener("pagehide", onLeave);
    document.addEventListener("visibilitychange", onHide);
    const offRemote = onRemote((m) => m.store === "docs" && (!m.app || m.app === this.app) && this.pull());
    return () => {
      live = false;
      window.removeEventListener("hashchange", onHash);
      window.removeEventListener("pagehide", onLeave);
      document.removeEventListener("visibilitychange", onHide);
      offRemote();
      this.flush();
    };
  }

  private async load(): Promise<Doc<S>[]> {
    if (!this.autosave || !idbAvailable()) return [];
    const all = await idb.byIndex<Doc<S>>("docs", "app", this.app);
    for (const u of this.takeUnsaved()) {
      const i = all.findIndex((d) => d.id === u.id);
      if (i >= 0 && all[i].updated >= u.updated) continue;
      if (i >= 0) all[i] = u;
      else all.push(u);
      await idb.put("docs", u);
    }
    this.stored = new Set(all.map((d) => d.id));
    return all.sort((a, b) => a.n - b.n).map((d) => this.cleanDoc(d));
  }

  /**
   * A database write started while the page closes may be cut off. Changes from the last moment are
   * therefore also put into localStorage, which is written at once, and picked up on the next visit.
   */
  private keepUnsaved() {
    if (!this.autosave || !this.dirty.size) return;
    const docs = this.docs.filter((d) => this.dirty.has(d.id) && !holdsFiles(d.state));
    const raw = JSON.stringify(docs);
    if (docs.length && raw.length < 1_000_000) writePref(`unsaved:${this.app}`, docs);
  }
  private takeUnsaved(): Doc<S>[] {
    const u = readPref<Doc<S>[]>(`unsaved:${this.app}`, []);
    if (u.length) removePrefs((k) => k === `unsaved:${this.app}`);
    return Array.isArray(u) ? u.filter((d) => d && typeof d.id === "string" && d.app === this.app) : [];
  }

  private openShared(shared: { state: unknown; settings: boolean }) {
    // A settings link carries only part of the state: lay it over a fresh document.
    const st = this.clean(shared.settings ? { ...(this.opts.initial() as object), ...(shared.state as object) } : shared.state);
    const cur = this.docs.find((d) => d.id === this.activeId)!;
    // Reuse an untouched draft, otherwise open the link in a new tab.
    if (cur.updated === 0 && this.docs.length === 1) this.docs = [{ ...cur, state: st }];
    else this.add(st);
    this.fromShare = shared.settings ? "settings" : "doc";
    clearShareHash();
  }

  /** Another browser tab saved documents of this app: take over what is newer there. */
  private async pull() {
    if (!this.ready || !this.autosave) return;
    const known = this.stored;
    const remote = await this.load().catch(() => null);
    if (!remote) return;
    const at = new Map(remote.map((d) => [d.id, d]));
    let next = this.docs.map((d) => {
      const r = at.get(d.id);
      if (!r || this.dirty.has(d.id) || r.updated <= d.updated) return d;
      this.hist.delete(d.id);
      return r;
    });
    // Deleted elsewhere: close it here too, except for the one being looked at.
    next = next.filter((d) => at.has(d.id) || !known.has(d.id) || this.dirty.has(d.id) || d.id === this.activeId);
    for (const r of remote) if (!next.some((d) => d.id === r.id) && !this.dirty.has(r.id)) next.push(r);
    this.docs = next;
    this.emit();
  }

  private add(state: S, title?: string) {
    const n = Math.max(0, ...this.docs.map((d) => d.n)) + 1;
    const now = Date.now();
    const d: Doc<S> = { id: `${this.app}:${uid()}`, app: this.app, n, title, state, created: now, updated: now };
    this.docs = [...this.docs, d];
    this.activeId = d.id;
    this.touch(d.id);
    return d;
  }

  private touch(id: string) {
    this.dirty.add(id);
    if (!this.autosave) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush(), 400);
  }

  private flush() {
    clearTimeout(this.timer);
    if (!this.autosave || !idbAvailable() || !this.dirty.size) return;
    const ids = [...this.dirty];
    this.dirty.clear();
    Promise.all(
      ids.map(async (id) => {
        const d = this.docs.find((x) => x.id === id);
        await (d ? idb.put("docs", d) : idb.del("docs", id));
        if (d) this.stored.add(id);
        else this.stored.delete(id);
      }),
    )
      .then(() => {
        notify({ store: "docs", app: this.app });
        this.setSaveFailed(false);
      })
      .catch(() => {
        // Storage full or blocked: keep the changes marked and say so instead of pretending.
        ids.forEach((id) => this.dirty.add(id));
        this.setSaveFailed(true);
      });
  }
  private setSaveFailed(v: boolean) {
    if (this.saveFailed === v) return;
    this.saveFailed = v;
    this.emit();
  }

  set = (upd: S | ((s: S) => S), key?: string) => {
    const i = this.docs.findIndex((d) => d.id === this.activeId);
    const d = this.docs[i];
    const next = typeof upd === "function" ? (upd as (s: S) => S)(d.state) : upd;
    if (Object.is(next, d.state)) return;
    const now = Date.now();
    this.hist.set(d.id, record(this.hist.get(d.id) ?? emptyHistory<S>(), d.state, key, now));
    this.docs = this.docs.with(i, { ...d, state: next, updated: now, created: d.created || now });
    this.touch(d.id);
    this.emit();
  };

  /** Change state without an undo step, e.g. when an entry page switches the app's mode. */
  setQuiet = (upd: (s: S) => S) => {
    const i = this.docs.findIndex((d) => d.id === this.activeId);
    const d = this.docs[i];
    const next = upd(d.state);
    if (Object.is(next, d.state)) return;
    this.docs = this.docs.with(i, { ...d, state: next });
    this.touch(d.id);
    this.emit();
  };

  private step(dir: "undo" | "redo") {
    const i = this.docs.findIndex((d) => d.id === this.activeId);
    const d = this.docs[i];
    const r = (dir === "undo" ? hUndo : hRedo)(this.hist.get(d.id) ?? emptyHistory<S>(), d.state);
    if (!r) return;
    this.hist.set(d.id, r[0]);
    this.docs = this.docs.with(i, { ...d, state: r[1], updated: Date.now() });
    this.touch(d.id);
    this.emit();
  }
  undo = () => this.step("undo");
  redo = () => this.step("redo");

  newDoc = (state?: S, title?: string) => {
    this.add(state === undefined ? this.opts.initial() : withDefaults(this.app, state, this.plain()), title);
    writePref(`active:${this.app}`, this.activeId);
    this.emit();
  };

  select = (id: string) => {
    if (!this.docs.some((d) => d.id === id)) return;
    this.activeId = id;
    writePref(`active:${this.app}`, id);
    this.emit();
  };

  /** Opened content takes the place of an empty document nobody has touched, instead of standing next to it. */
  dropDraft = (id: string) => {
    const old = this.docs.find((d) => d.id === id);
    if (!old || old.updated > 0 || this.activeId === id) return;
    this.hist.delete(id);
    this.docs = this.docs.filter((d) => d.id !== id).map((d) => (d.id === this.activeId ? { ...d, n: old.n } : d));
    this.touch(this.activeId);
    this.emit();
  };

  close = (id: string) => {
    const i = this.docs.findIndex((d) => d.id === id);
    if (i < 0) return;
    const doc = this.docs[i];
    // Closing deletes the stored copy, so the last few stay reopenable until the page is left.
    if (doc.updated > 0) this.closed = [...this.closed.slice(-9), { doc, at: i, hist: this.hist.get(id) }];
    this.hist.delete(id);
    this.docs = this.docs.filter((d) => d.id !== id);
    this.touch(id);
    if (!this.docs.length) this.add(this.opts.initial());
    if (this.activeId === id) this.activeId = this.docs[Math.max(0, i - 1)].id;
    this.emit();
  };

  reopen = () => {
    const c = this.closed.at(-1);
    if (!c) return;
    this.closed = this.closed.slice(0, -1);
    this.docs = this.docs.toSpliced(Math.min(c.at, this.docs.length), 0, c.doc);
    if (c.hist) this.hist.set(c.doc.id, c.hist);
    this.activeId = c.doc.id;
    writePref(`active:${this.app}`, this.activeId);
    this.touch(c.doc.id);
    this.emit();
  };

  rename = (id: string, title: string, typing = false) => {
    this.docs = this.docs.map((d) => (d.id === id ? { ...d, title: (typing ? title : title.trim()) || undefined } : d));
    this.touch(id);
    this.emit();
  };

  /** Keep the current state of the active document under a name. */
  saveVersion = (name: string) => {
    const i = this.docs.findIndex((d) => d.id === this.activeId);
    const d = this.docs[i];
    const now = Date.now();
    const v: Version<S> = { id: uid(), name: name.trim() || new Date(now).toLocaleString(), at: now, state: d.state };
    this.docs = this.docs.with(i, { ...d, versions: [v, ...(d.versions ?? [])].slice(0, MAX_VERSIONS), created: d.created || now, updated: d.updated || now });
    this.touch(d.id);
    this.emit();
    return v;
  };

  /** Go back to a saved state. This is one undo step, so it can be taken back. */
  restoreVersion = (vid: string) => {
    const v = this.docs.find((d) => d.id === this.activeId)?.versions?.find((x) => x.id === vid);
    if (v) this.set(v.state);
  };

  /** Open a saved state next to the current one, as its own document. */
  versionAsDoc = (vid: string) => {
    const d = this.docs.find((x) => x.id === this.activeId);
    const v = d?.versions?.find((x) => x.id === vid);
    if (!d || !v) return;
    this.newDoc(v.state, v.name);
  };

  deleteVersion = (vid: string) => {
    const i = this.docs.findIndex((d) => d.id === this.activeId);
    const d = this.docs[i];
    this.docs = this.docs.with(i, { ...d, versions: (d.versions ?? []).filter((v) => v.id !== vid) });
    this.touch(d.id);
    this.emit();
  };

  setAutosave = async (on: boolean) => {
    this.autosave = on;
    writePref(`autosave:${this.app}`, on);
    if (idbAvailable()) {
      if (on) {
        this.docs.forEach((d) => this.dirty.add(d.id));
        this.flush();
      } else {
        const stored = await idb.byIndex<Doc<S>>("docs", "app", this.app).catch(() => []);
        await Promise.all(stored.map((d) => idb.del("docs", d.id)));
        notify({ store: "docs", app: this.app });
      }
    }
    this.emit();
  };

  dismissShare = () => {
    this.fromShare = false;
    this.emit();
  };
}

export function useDocuments<S>(app: string, opts: DocsOptions<S>) {
  const [store] = useState(() => new DocStore<S>(app, opts));
  const snap = useSyncExternalStore(store.subscribe, store.get, store.get);
  useEffect(() => store.start(), [store]);
  return { ...snap, store };
}

/** Entry pages open an app in a mode: once the stored documents are loaded, switch the active one. */
export function useEntryMode<S extends { mode: string }>(docs: { ready: boolean; store: DocStore<S> }, mode: string | undefined) {
  const { ready, store } = docs;
  useEffect(() => {
    if (ready && mode && !docs.store.get().fromShare) store.setQuiet((s) => (s.mode === mode ? s : { ...s, mode }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, mode, store]);
}
export type DocsApi<S> = ReturnType<typeof useDocuments<S>>;

export function docTitle<S>(d: Doc<S>, auto: ((s: S) => string | null | undefined) | undefined, untitled: (n: number) => string) {
  return d.title || auto?.(d.state) || untitled(d.n);
}
