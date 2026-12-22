"use client";

import { pageHref } from "@/lib/slugs";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Download, Trash2, Upload } from "lucide-react";
import { useLang } from "@/components/providers/lang";
import { Button } from "@/components/ui/button";
import { Emblem } from "@/components/brand/emblem";
import { appById, appHref } from "@/lib/catalog";
import { downloadText, formatBytes } from "@/lib/utils";
import { idb, idbAvailable, notify, onChange } from "./idb";
import { parseBackup, serialize, sizeOf } from "./backup";
import { listPrefs, rawPref, removePrefs, writePref } from "./prefs";
import { disconnect, useSync } from "./sync/engine";
import type { Doc } from "./documents";
import type { TrayItem } from "./tray";

const T = {
  en: {
    docs: "Documents",
    noDocs: "No saved documents. Apps save your work here when “Save documents on this device” is on.",
    docCount: (n: number) => `${n} ${n === 1 ? "document" : "documents"}`,
    open: "Open",
    del: "Delete",
    sure: "Really delete?",
    tray: "Tray",
    trayCount: (n: number) => `${n} ${n === 1 ? "item" : "items"}`,
    settings: "Settings, presets and favorites",
    settingsCount: (n: number) => `${n} ${n === 1 ? "entry" : "entries"}`,
    total: "Used on this device",
    exportAll: "Export everything",
    importAll: "Import backup",
    imported: (n: number) => `${n} ${n === 1 ? "document" : "documents"} imported.`,
    importFailed: "Not everything could be imported. The storage may be full.",
    badFile: "This file is not a plumari backup.",
    deleteAll: "Delete everything",
    deleted: "Everything is deleted.",
    updated: "changed",
    account: "This device is connected to your account. Deleting here disconnects it; the encrypted copy of your settings stays on the server until you delete the account.",
    accountLink: "Account settings",
  },
  de: {
    docs: "Dokumente",
    noDocs: "Keine gespeicherten Dokumente. Apps speichern deine Arbeit hier, wenn „Dokumente auf diesem Gerät speichern“ an ist.",
    docCount: (n: number) => `${n} ${n === 1 ? "Dokument" : "Dokumente"}`,
    open: "Öffnen",
    del: "Löschen",
    sure: "Wirklich löschen?",
    tray: "Ablage",
    trayCount: (n: number) => `${n} ${n === 1 ? "Eintrag" : "Einträge"}`,
    settings: "Einstellungen, Vorlagen und Favoriten",
    settingsCount: (n: number) => `${n} ${n === 1 ? "Eintrag" : "Einträge"}`,
    total: "Belegt auf diesem Gerät",
    exportAll: "Alles exportieren",
    importAll: "Sicherung importieren",
    imported: (n: number) => `${n} ${n === 1 ? "Dokument" : "Dokumente"} importiert.`,
    importFailed: "Nicht alles konnte importiert werden. Vielleicht ist der Speicher voll.",
    badFile: "Diese Datei ist keine plumari-Sicherung.",
    deleteAll: "Alles löschen",
    deleted: "Alles ist gelöscht.",
    updated: "geändert",
    account: "Dieses Gerät ist mit deinem Konto verbunden. Löschen trennt ihn nur vom Konto. Die verschlüsselte Kopie deiner Einstellungen bleibt auf dem Server, bis du das Konto löschst.",
    accountLink: "Kontoeinstellungen",
  },
};

/** Imported settings count as changed now, so they also win on other devices. */
function importPref(key: string, raw: string) {
  try {
    writePref(key, JSON.parse(raw));
  } catch {}
}

type Data = { docs: Doc<unknown>[]; tray: TrayItem[]; prefs: { key: string; bytes: number }[]; usage?: number };

/** Two-step delete: the first click arms, the second deletes. No modal dialog needed. */
export function DangerButton({ label, sure, onConfirm, size = "sm", icon }: { icon?: React.ReactNode; label: string; sure: string; onConfirm: () => void; size?: "sm" | "md" }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(t);
  }, [armed]);
  return (
    <Button
      size={size}
      variant={armed ? "primary" : "secondary"}
      className={armed ? "bg-err hover:bg-err" : "text-err"}
      onClick={() => (armed ? (setArmed(false), onConfirm()) : setArmed(true))}
    >
      {icon ?? <Trash2 size={16} aria-hidden />}
      {armed ? sure : label}
    </Button>
  );
}

export function DataManager() {
  const { lang } = useLang();
  const s = T[lang];
  const [d, setD] = useState<Data | null>(null);
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const account = useSync();
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let live = true;
    const load = async () => {
      const [docs, tray] = idbAvailable() ? await Promise.all([idb.all<Doc<unknown>>("docs"), idb.all<TrayItem>("tray")]).catch(() => [[], []] as [Doc<unknown>[], TrayItem[]]) : [[], []];
      const est = await navigator.storage?.estimate?.().catch(() => undefined);
      if (live) setD({ docs, tray, prefs: listPrefs(), usage: est?.usage });
    };
    load();
    const off = onChange(load);
    return () => {
      live = false;
      off();
    };
  }, []);

  const reload = () => notify({ store: "kv" });
  const byApp = new Map<string, Doc<unknown>[]>();
  d?.docs.forEach((x) => byApp.set(x.app, [...(byApp.get(x.app) ?? []), x]));
  const date = (n: number) => new Intl.DateTimeFormat(lang, { dateStyle: "medium", timeStyle: "short" }).format(n);

  const exportAll = async () => {
    const prefs = Object.fromEntries(listPrefs().map((p) => [p.key, rawPref(p.key) ?? ""]));
    downloadText(await serialize({ docs: d?.docs ?? [], tray: d?.tray ?? [], prefs }), "plumari-backup.json", "application/json");
  };
  const importAll = async (f: File) => {
    let b: ReturnType<typeof parseBackup>;
    try {
      b = parseBackup(await f.text());
    } catch {
      return setMsg({ text: s.badFile, bad: true });
    }
    try {
      for (const doc of b.docs) await idb.put("docs", doc);
      for (const t of b.tray) await idb.put("tray", t);
      for (const [k, v] of Object.entries(b.prefs)) if (k !== "meta") importPref(k, v);
      setMsg({ text: s.imported(b.docs.length) });
    } catch {
      setMsg({ text: s.importFailed, bad: true });
    }
    notify({ store: "docs" });
    notify({ store: "tray" });
  };
  const deleteApp = async (app: string) => {
    await Promise.all((byApp.get(app) ?? []).map((x) => idb.del("docs", x.id)));
    notify({ store: "docs", app });
  };
  const deleteAll = async () => {
    await disconnect();
    if (idbAvailable()) await Promise.all([idb.clear("docs"), idb.clear("tray"), idb.clear("kv")]);
    removePrefs(() => true);
    try {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k.startsWith("plumari")).map((k) => caches.delete(k)));
    } catch {}
    setMsg({ text: s.deleted });
    reload();
  };

  if (!d) return <div className="mt-10 h-64 animate-pulse rounded-lg border border-line bg-surface" aria-busy="true" />;

  return (
    <div className="mt-10 flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-line bg-surface p-5">
        <div className="mr-auto">
          <p className="text-sm text-muted">{s.total}</p>
          <p className="font-mono text-2xl font-semibold tabular-nums">{d.usage !== undefined ? formatBytes(d.usage, lang) : "–"}</p>
        </div>
        <Button onClick={exportAll}><Download size={16} aria-hidden />{s.exportAll}</Button>
        <Button onClick={() => fileRef.current?.click()}><Upload size={16} aria-hidden />{s.importAll}</Button>
        <DangerButton size="md" label={s.deleteAll} sure={s.sure} onConfirm={deleteAll} />
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => e.target.files?.[0] && (importAll(e.target.files[0]), (e.target.value = ""))} />
        <p role="status" className={`w-full text-sm font-medium empty:hidden ${msg?.bad ? "text-err" : "text-ok"}`}>{msg?.text}</p>
        {account.key && (
          <p className="w-full text-sm text-muted">
            {s.account} <Link href={`${pageHref(lang, "profile")}#account`} className="font-semibold text-primary underline underline-offset-4">{s.accountLink}</Link>
          </p>
        )}
      </div>

      <section aria-labelledby="docs-h" className="rounded-lg border border-line bg-surface">
        <h2 id="docs-h" className="border-b border-line px-5 py-4 text-lg font-bold">{s.docs}</h2>
        {byApp.size === 0 ? (
          <p className="p-5 text-muted">{s.noDocs}</p>
        ) : (
          <ul>
            {[...byApp].map(([app, docs]) => {
              const a = appById(app);
              const last = Math.max(...docs.map((x) => x.updated));
              return (
                <li key={app} data-cat={a?.cat} className="flex flex-wrap items-center gap-4 border-b border-line px-5 py-4 last:border-b-0">
                  {a && <Emblem cat={a.cat} size={36} />}
                  <div className="mr-auto min-w-0">
                    <p className="font-semibold">{a?.name[lang] ?? app}</p>
                    <p className="text-sm text-muted">
                      {s.docCount(docs.length)}, {formatBytes(sizeOf(docs), lang)}, {s.updated} {last ? date(last) : "–"}
                    </p>
                    <p className="mt-1 truncate text-[13px] text-subtle">{docs.map((x) => x.title).filter(Boolean).join(", ")}</p>
                  </div>
                  {a && <Button asChild size="sm"><Link href={appHref(lang, a)}>{s.open}</Link></Button>}
                  <DangerButton label={s.del} sure={s.sure} onConfirm={() => deleteApp(app)} />
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <div className="grid gap-4 sm:grid-cols-2">
        <section className="flex items-center gap-4 rounded-lg border border-line bg-surface p-5">
          <div className="mr-auto">
            <h2 className="font-bold">{s.tray}</h2>
            <p className="text-sm text-muted">{s.trayCount(d.tray.length)}</p>
          </div>
          {d.tray.length > 0 && <DangerButton label={s.del} sure={s.sure} onConfirm={async () => (await idb.clear("tray"), notify({ store: "tray" }))} />}
        </section>
        <section className="flex items-center gap-4 rounded-lg border border-line bg-surface p-5">
          <div className="mr-auto">
            <h2 className="font-bold">{s.settings}</h2>
            <p className="text-sm text-muted">{s.settingsCount(d.prefs.length)}, {formatBytes(d.prefs.reduce((n, p) => n + p.bytes, 0), lang)}</p>
          </div>
          {d.prefs.length > 0 && <DangerButton label={s.del} sure={s.sure} onConfirm={async () => (await disconnect(), removePrefs(() => true), reload())} />}
        </section>
      </div>
    </div>
  );
}
