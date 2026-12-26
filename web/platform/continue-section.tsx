"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useLang } from "@/components/providers/lang";
import { Emblem } from "@/components/brand/emblem";
import { appById, appHref } from "@/lib/catalog";
import { idb, idbAvailable, onChange } from "./idb";
import { writePref } from "./prefs";
import { isPaper, paperHref } from "~/science/papers";
import type { Doc } from "./documents";

/** Start page: the documents you worked on last, one click back into them. Only shown when there are some. */
const T = {
  en: { title: "Continue where you left off", untitled: "Untitled", ago: (m: number) => (m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`) },
  de: { title: "Weitermachen", untitled: "Ohne Titel", ago: (m: number) => (m < 1 ? "gerade eben" : m < 60 ? `vor ${m} Min.` : m < 1440 ? `vor ${Math.round(m / 60)} Std.` : `vor ${Math.round(m / 1440)} Tagen`) },
};

function preview(state: unknown): string {
  if (!state || typeof state !== "object") return "";
  const s = state as Record<string, unknown>;
  if (typeof s.text === "string") return s.text.replace(/\s+/g, " ").slice(0, 80);
  if (Array.isArray(s.files)) return (s.files as { name: string }[]).map((f) => f.name).join(", ").slice(0, 80);
  if (typeof s.url === "string" && s.kind === "url") return s.url;
  return "";
}

function headline(state: unknown): string {
  const s = (state ?? {}) as Record<string, unknown>;
  if (typeof s.text === "string") {
    try {
      const v = JSON.parse(s.text);
      if (v && typeof v.name === "string") return v.name;
    } catch {}
    return s.text.split("\n").find((l) => l.trim())?.replace(/^#+\s*/, "").slice(0, 40) ?? "";
  }
  return preview(state).slice(0, 40);
}

export function ContinueSection() {
  const { lang } = useLang();
  const s = T[lang];
  const [docs, setDocs] = useState<Doc<unknown>[]>([]);
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (!idbAvailable()) return;
    let live = true;
    const load = () =>
      idb
        .all<Doc<unknown>>("docs")
        .then((all) => {
          if (!live) return;
          setDocs(all.filter((d) => d.updated > 0 && appById(d.app)).sort((a, b) => b.updated - a.updated).slice(0, 4));
          setNow(Date.now());
        })
        .catch(() => {});
    load();
    const off = onChange((m) => m.store === "docs" && load());
    return () => {
      live = false;
      off();
    };
  }, []);
  if (!docs.length) return null;
  return (
    <section aria-labelledby="continue" className="mx-auto w-full max-w-[1200px] px-4 sm:px-6 lg:px-10">
      <h2 id="continue" className="mb-5 text-[24px] font-bold sm:text-[26px]">{s.title}</h2>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {docs.map((d) => {
          const a = appById(d.app)!;
          return (
            <li key={d.id} data-cat={a.cat}>
              <Link
                href={d.app === "write" && isPaper(d.state as { mode: string }) ? paperHref("academic", lang) : appHref(lang, a)}
                onClick={() => writePref(`active:${d.app}`, d.id)}
                className="tool-card sheen-hover flex h-full flex-col gap-2 rounded-md border border-line bg-surface p-4 hover:border-line-strong"
              >
                <span className="flex items-center gap-2 text-[13px] font-semibold text-cat">
                  <Emblem cat={a.cat} size={22} />
                  {a.name[lang]}
                </span>
                <span className="truncate font-semibold">{d.title || headline(d.state) || s.untitled}</span>
                <span className="line-clamp-2 min-h-[2.5em] text-[13px] text-muted">{preview(d.state)}</span>
                <span className="mt-auto text-[12px] text-subtle">{s.ago(Math.round((now - d.updated) / 60000))}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
