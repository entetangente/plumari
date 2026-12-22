"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, Eye, EyeOff, Plus, Undo2, X } from "lucide-react";
import { useLang } from "@/components/providers/lang";
import { useFavorites } from "@/components/providers/favorites";
import { Emblem } from "@/components/brand/emblem";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Select } from "@/components/ui/field";
import { Segmented } from "@/components/ui/segmented";
import { appById, appHref, CATEGORIES, TOOLS, toolById, type CatId } from "@/lib/catalog";
import { cn } from "@/lib/utils";
import { PLATFORM_KEYS, type PlatformCommand } from "../commands";
import { DangerButton } from "../data-manager";
import { defaultKey } from "../documents";
import { readPref, removePref, usePrefGroup, writePref } from "../prefs";
import type { Preset } from "../presets";
import { PS } from "../strings";
import { AccountPanel } from "./account-panel";
import { AS } from "./account-strings";
import { useCollections } from "./home-sections";
import { KeyRecorder } from "./key-recorder";
import { newId, sectionOrder, useHome, useKeys, useLook, type Accent, type Collection, type Home, type Look, type SectionId, type Theme } from "./model";
import { PersonalFeather } from "./personal-feather";
import { createProfile, deleteProfile, MAIN, switchProfile, updateProfile, useProfiles } from "./profiles";
import { STARTERS, type Starter } from "./starters";

const T = {
  en: {
    title: "My plumari",
    lead: "Set plumari up the way you work. Everything here is saved on this device and works without an account.",
    feather: "Your feather gets its colours from the families you pin tools from.",
    nav: { start: "Quick start", home: "Start page", collections: "Collections", look: "Look", keys: "Shortcuts", apps: "App defaults", profiles: "Profiles", account: "Account" },
    startLead: "What do you mostly use plumari for? This pins matching tools and tidies the start page. You can change everything afterwards.",
    applied: (n: string) => `“${n}” is set up.`,
    undo: "Undo",
    homeLead: "Choose what appears on the start page and in which order.",
    hero: "Top of the page",
    heroFull: "With feather",
    heroCompact: "Compact",
    sections: { pinned: "Pinned", collections: "Collections", continue: "Continue where you left off", flows: "Flows", popular: "Popular tools", families: "The six families", info: "News and privacy" } as Record<SectionId, string>,
    up: "Move up", down: "Move down", show: "Show", hide: "Hide",
    pins: "Pinned tools",
    pinsEmpty: "Nothing pinned yet. Choose a tool here or use the star on any tool.",
    addTool: "Add a tool…",
    removeTool: (n: string) => `Remove ${n}`,
    colLead: "Group tools that belong together, for example for a recurring task.",
    colNew: "New collection",
    colName: "Name",
    colColor: "Colour",
    colDefault: "My collection",
    del: "Delete", sure: "Really delete?",
    lookLead: "Applies to every page.",
    theme: "Theme", themes: { system: "Like the system", light: "Light", dark: "Dark" },
    accent: "Accent colour",
    contrast: "Stronger contrast for text and lines",
    motion: "Less motion",
    keysLead: "Click a shortcut and press the keys you prefer. Shortcuts of a single app can be changed in that app under “Keyboard shortcuts”.",
    keysOpen: "Open tools directly",
    keysOpenLead: "Give the tools you need often their own shortcut, for example Alt+1.",
    keysAll: "In every app",
    appsLead: "Save your usual settings in an app under “App settings”. New documents then start with them. Your presets are listed here too.",
    appsEmpty: "No own defaults or presets yet.",
    appDefault: "Own default for new documents",
    openApp: "Open",
    profLead: "Keep separate setups, for example for work and private. Each profile has its own start page, collections, look, shortcuts and defaults. Documents are shared by all profiles.",
    profName: "Name of this profile", standard: "Standard", current: "Active", use: "Switch", profNew: "New profile", profCopy: "Start with a copy of the current profile", create: "Create",
  },
  de: {
    title: "Mein plumari",
    lead: "Richte plumari so ein, wie du arbeitest. Alles hier wird auf diesem Gerät gespeichert und funktioniert ohne Konto.",
    feather: "Deine Feder bekommt ihre Farben von den Familien, aus denen du Tools anheftest.",
    nav: { start: "Schnellstart", home: "Startseite", collections: "Sammlungen", look: "Aussehen", keys: "Tastenkürzel", apps: "App-Vorgaben", profiles: "Profile", account: "Konto" },
    startLead: "Wofür nutzt du plumari vor allem? Das heftet passende Tools an und räumt die Startseite auf. Du kannst danach alles ändern.",
    applied: (n: string) => `„${n}“ ist eingerichtet.`,
    undo: "Rückgängig",
    homeLead: "Bestimme, was auf der Startseite steht und in welcher Reihenfolge.",
    hero: "Seitenanfang",
    heroFull: "Mit Feder",
    heroCompact: "Kompakt",
    sections: { pinned: "Angeheftet", collections: "Sammlungen", continue: "Weitermachen", flows: "Abläufe", popular: "Beliebte Tools", families: "Die sechs Familien", info: "Neues und Datenschutz" } as Record<SectionId, string>,
    up: "Nach oben", down: "Nach unten", show: "Einblenden", hide: "Ausblenden",
    pins: "Angeheftete Tools",
    pinsEmpty: "Noch nichts angeheftet. Wähle hier ein Tool oder nutze den Stern an jedem Tool.",
    addTool: "Tool hinzufügen…",
    removeTool: (n: string) => `${n} entfernen`,
    colLead: "Fasse Tools zusammen, die zusammengehören, zum Beispiel für eine wiederkehrende Aufgabe.",
    colNew: "Neue Sammlung",
    colName: "Name",
    colColor: "Farbe",
    colDefault: "Meine Sammlung",
    del: "Löschen", sure: "Wirklich löschen?",
    lookLead: "Gilt für alle Seiten.",
    theme: "Farbschema", themes: { system: "Wie das System", light: "Hell", dark: "Dunkel" },
    accent: "Akzentfarbe",
    contrast: "Stärkerer Kontrast für Text und Linien",
    motion: "Weniger Bewegung",
    keysLead: "Klick auf ein Kürzel und drück die Tasten, die dir lieber sind. Kürzel einer einzelnen App änderst du dort unter „Tastenkürzel“.",
    keysOpen: "Tools direkt öffnen",
    keysOpenLead: "Gib Tools, die du oft brauchst, ein eigenes Kürzel, zum Beispiel Alt+1.",
    keysAll: "In jeder App",
    appsLead: "Sichere deine üblichen Einstellungen in einer App unter „App-Einstellungen“. Neue Dokumente starten dann damit. Auch deine Vorlagen stehen hier.",
    appsEmpty: "Noch keine eigenen Vorgaben oder Vorlagen.",
    appDefault: "Eigene Vorgabe für neue Dokumente",
    openApp: "Öffnen",
    profLead: "Halte Einrichtungen getrennt, zum Beispiel für Arbeit und Privat. Jedes Profil hat eigene Startseite, Sammlungen, Aussehen, Kürzel und Vorgaben. Dokumente gelten für alle Profile.",
    profName: "Name dieses Profils", standard: "Standard", current: "Aktiv", use: "Wechseln", profNew: "Neues Profil", profCopy: "Mit einer Kopie des aktuellen Profils beginnen", create: "Anlegen",
  },
};
type S = (typeof T)["en"];
const NAV = ["start", "home", "collections", "look", "keys", "apps", "profiles", "account"] as const;
const noop = () => () => {};

export function ProfilePage() {
  const { lang } = useLang();
  const s = T[lang];
  // Everything below depends on this browser's storage, so it renders after hydration.
  const ready = useSyncExternalStore(noop, () => true, () => false);
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (ready && id && !id.includes("=")) document.getElementById(id)?.scrollIntoView();
  }, [ready]);

  return (
    <>
      <div className="flex items-center gap-5 sm:gap-7">
        <PersonalFeather size={92} className="shrink-0 max-sm:size-16" />
        <div>
          <h1 className="text-[32px] leading-tight font-bold tracking-[-0.035em] sm:text-[40px]">{s.title}</h1>
          <p className="mt-2 max-w-[62ch] text-[17px] leading-relaxed text-muted">{s.lead}</p>
        </div>
      </div>
      <div className="mt-10 grid gap-8 lg:grid-cols-[190px_minmax(0,1fr)] lg:gap-12">
        <nav aria-label={s.title} className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] lg:mx-0 lg:overflow-visible lg:px-0">
          <ul className="flex gap-1 lg:sticky lg:top-24 lg:flex-col">
            {NAV.map((k) => (
              <li key={k}><a href={`#${k}`} className="flex h-10 items-center rounded-sm px-3 text-[15px] font-medium whitespace-nowrap text-muted hover:bg-surface-2 hover:text-ink">{s.nav[k]}</a></li>
            ))}
          </ul>
        </nav>
        {ready ? (
          <div className="flex min-w-0 flex-col gap-6">
            <Block id="start" title={s.nav.start} lead={s.startLead}><Starters s={s} /></Block>
            <Block id="home" title={s.nav.home} lead={s.homeLead}><HomeEditor s={s} /></Block>
            <Block id="collections" title={s.nav.collections} lead={s.colLead}><Collections s={s} /></Block>
            <Block id="look" title={s.nav.look} lead={s.lookLead}><LookEditor s={s} /></Block>
            <Block id="keys" title={s.nav.keys} lead={s.keysLead}><KeysEditor s={s} /></Block>
            <Block id="apps" title={s.nav.apps} lead={s.appsLead}><AppsList s={s} /></Block>
            <Block id="profiles" title={s.nav.profiles} lead={s.profLead}><Profiles s={s} /></Block>
            <Block id="account" title={AS[lang].title} lead={AS[lang].lead}><AccountPanel /></Block>
          </div>
        ) : (
          <div className="h-96 animate-pulse rounded-lg border border-line bg-surface" aria-busy="true" />
        )}
      </div>
    </>
  );
}

function Block({ id, title, lead, children }: { id: string; title: string; lead: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-24 rounded-lg border border-line bg-surface p-5 sm:p-6">
      <h2 id={`${id}-h`} className="text-xl font-bold">{title}</h2>
      <p className="mt-1.5 mb-5 max-w-[66ch] text-[15px] leading-relaxed text-muted">{lead}</p>
      {children}
    </section>
  );
}

function Starters({ s }: { s: S }) {
  const { lang } = useLang();
  const [before, setBefore] = useState<{ name: string; vals: [string, unknown][] } | null>(null);
  const apply = (st: Starter) => {
    setBefore({ name: st.name[lang], vals: ["favorites", "look", "home"].map((k) => [k, readPref<unknown>(k, null)]) });
    writePref("favorites", st.tools);
    writePref("look", { ...readPref<Look>("look", {}), accent: st.accent });
    writePref("home", st.home);
  };
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        {STARTERS.map((st) => (
          <button key={st.id} type="button" data-cat={st.accent} onClick={() => apply(st)} className="flex items-center gap-3 rounded-md border border-line p-3.5 text-left transition-colors hover:border-cat hover:bg-cat-tint">
            <Emblem cat={st.accent as CatId} size={38} />
            <span className="min-w-0">
              <span className="block font-semibold">{st.name[lang]}</span>
              <span className="line-clamp-2 text-[13px] leading-snug text-muted">{st.tools.slice(0, 4).map((id) => toolById(id)?.name[lang]).filter(Boolean).join(", ")}</span>
            </span>
          </button>
        ))}
      </div>
      <div role="status">
        {before && (
          <p className="mt-4 flex flex-wrap items-center gap-3 text-[15px] font-medium">
            {s.applied(before.name)}
            <Button size="sm" onClick={() => {
              before.vals.forEach(([k, v]) => (v === null ? removePref(k) : writePref(k, v)));
              setBefore(null);
            }}><Undo2 size={15} aria-hidden />{s.undo}</Button>
          </p>
        )}
      </div>
    </>
  );
}

const move = <X,>(a: X[], i: number, d: number) => {
  const out = [...a];
  const [x] = out.splice(i, 1);
  out.splice(i + d, 0, x);
  return out;
};
const iconBtn = "inline-flex size-9 items-center justify-center rounded-sm text-muted hover:bg-surface-2 hover:text-ink disabled:pointer-events-none disabled:opacity-30";

function HomeEditor({ s }: { s: S }) {
  const [home, setHome] = useHome();
  const { favs, set } = useFavorites();
  const order = sectionOrder(home);
  const patch = (p: Home) => setHome((h) => ({ ...h, ...p }));
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col items-start gap-1.5">
        <span className="text-sm font-semibold">{s.hero}</span>
        <Segmented label={s.hero} value={home.hero ?? "full"} onChange={(hero) => patch({ hero })} options={[{ value: "full", label: s.heroFull }, { value: "compact", label: s.heroCompact }]} />
      </div>
      <ol className="rounded-md border border-line">
        {order.map((id, i) => {
          const off = home.hidden?.includes(id) ?? false;
          const name = s.sections[id];
          return (
            <li key={id} className="flex min-h-12 items-center gap-1 border-b border-line py-1 pr-1.5 pl-4 last:border-b-0">
              <span className={cn("mr-auto text-[15px] font-medium", off && "text-subtle line-through")}>{name}</span>
              <button type="button" className={iconBtn} disabled={i === 0} aria-label={`${s.up}: ${name}`} title={s.up} onClick={() => patch({ order: move(order, i, -1) })}><ArrowUp size={17} /></button>
              <button type="button" className={iconBtn} disabled={i === order.length - 1} aria-label={`${s.down}: ${name}`} title={s.down} onClick={() => patch({ order: move(order, i, 1) })}><ArrowDown size={17} /></button>
              <button type="button" className={iconBtn} aria-pressed={!off} aria-label={`${s.show}: ${name}`} title={off ? s.show : s.hide} onClick={() => patch({ hidden: off ? (home.hidden ?? []).filter((x) => x !== id) : [...(home.hidden ?? []), id] })}>{off ? <EyeOff size={17} /> : <Eye size={17} />}</button>
            </li>
          );
        })}
      </ol>
      <div>
        <h3 className="mb-2 text-sm font-semibold">{s.pins}</h3>
        {favs.length === 0 && <p className="mb-3 text-sm text-muted">{s.pinsEmpty}</p>}
        <ToolList s={s} ids={favs} onChange={set} />
        <p className="mt-3 text-[13px] text-muted">{s.feather}</p>
      </div>
    </div>
  );
}

/** Ordered list of tools as chips with an "add" select. Used for pins and collections. */
function ToolList({ s, ids, onChange }: { s: S; ids: string[]; onChange: (ids: string[]) => void }) {
  const { lang } = useLang();
  return (
    <div className="flex flex-wrap items-center gap-2">
      {ids.map((id, i) => {
        const t = toolById(id);
        if (!t) return null;
        return (
          <span key={id} data-cat={t.cat} className="inline-flex h-10 items-center gap-2 rounded-sm border border-cat/30 bg-cat-tint pr-1 pl-2 text-sm font-medium">
            <Emblem cat={t.cat} size={22} />
            {t.name[lang]}
            <span className="flex">
              {i > 0 && <button type="button" aria-label={`${s.up}: ${t.name[lang]}`} title={s.up} onClick={() => onChange(move(ids, i, -1))} className="inline-flex size-7 items-center justify-center rounded-[6px] text-cat hover:bg-surface"><ArrowUp size={14} className="-rotate-90" /></button>}
              <button type="button" aria-label={s.removeTool(t.name[lang])} title={s.removeTool(t.name[lang])} onClick={() => onChange(ids.filter((x) => x !== id))} className="inline-flex size-7 items-center justify-center rounded-[6px] text-cat hover:bg-surface"><X size={14} /></button>
            </span>
          </span>
        );
      })}
      <ToolSelect label={s.addTool} skip={ids} onPick={(id) => onChange([...ids, id])} />
    </div>
  );
}

function ToolSelect({ label, skip, onPick }: { label: string; skip: string[]; onPick: (id: string) => void }) {
  const { lang } = useLang();
  return (
    <Select aria-label={label} value="" onChange={(e) => e.target.value && onPick(e.target.value)} className="h-10 w-auto text-sm">
      <option value="">{label}</option>
      {CATEGORIES.map((c) => (
        <optgroup key={c.id} label={c.name}>
          {TOOLS.filter((t) => t.cat === c.id && !skip.includes(t.id)).map((t) => <option key={t.id} value={t.id}>{t.name[lang]}</option>)}
        </optgroup>
      ))}
    </Select>
  );
}

function Swatches({ label, value, onChange, brand }: { label: string; value: Accent; onChange: (v: Accent) => void; brand?: boolean }) {
  const all: { id: Accent; name: string }[] = [...(brand ? [{ id: "plumari" as const, name: "plumari" }] : []), ...CATEGORIES.map((c) => ({ id: c.id as Accent, name: c.name }))];
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {all.map((a) => (
        <label key={a.id} data-cat={a.id === "plumari" ? undefined : a.id} title={a.name} className={cn("relative inline-flex size-10 cursor-pointer items-center justify-center rounded-[12px_0_12px_12px] border-2 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--focus)]", value === a.id ? "border-ink" : "border-transparent hover:border-line-strong")}>
          <input type="radio" name={label} className="sr-only" checked={value === a.id} onChange={() => onChange(a.id)} />
          <span aria-hidden className="size-7 rounded-[8px_0_8px_8px]" style={{ background: a.id === "plumari" ? "#5340D6" : "var(--cat-solid)" }} />
          <span className="sr-only">{a.name}</span>
        </label>
      ))}
    </div>
  );
}

function Collections({ s }: { s: S }) {
  const list = useCollections();
  const save = (id: string, c: Collection) => writePref(`collection:${id}`, c);
  return (
    <div className="flex flex-col gap-4">
      {list.map(({ id, value: c }) => (
        <div key={id} data-cat={c.cat} className="flex flex-col gap-4 rounded-md border border-line border-l-4 border-l-cat p-4">
          <div className="flex flex-wrap items-end gap-4">
            <Field label={s.colName} htmlFor={`cn-${id}`} className="min-w-[200px] flex-1">
              <Input id={`cn-${id}`} value={c.name} maxLength={60} onChange={(e) => save(id, { ...c, name: e.target.value })} />
            </Field>
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-semibold">{s.colColor}</span>
              <Swatches label={`${s.colColor}: ${c.name}`} value={c.cat} onChange={(v) => save(id, { ...c, cat: v as CatId })} />
            </div>
          </div>
          <ToolList s={s} ids={c.tools} onChange={(tools) => save(id, { ...c, tools })} />
          <div><DangerButton label={s.del} sure={s.sure} onConfirm={() => removePref(`collection:${id}`)} /></div>
        </div>
      ))}
      <div>
        <Button onClick={() => save(newId(), { name: s.colDefault, cat: CATEGORIES[list.length % CATEGORIES.length].id, tools: [], pos: Math.max(0, ...list.map((c) => c.value.pos)) + 1 })}>
          <Plus size={16} aria-hidden />{s.colNew}
        </Button>
      </div>
    </div>
  );
}

function LookEditor({ s }: { s: S }) {
  const [look, set] = useLook();
  const patch = (p: Look) => set((l) => ({ ...l, ...p }));
  return (
    <div className="flex flex-col items-start gap-5">
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold">{s.theme}</span>
        <Segmented<Theme> label={s.theme} value={look.theme ?? "system"} onChange={(theme) => patch({ theme })} options={(["system", "light", "dark"] as const).map((v) => ({ value: v, label: s.themes[v] }))} />
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold">{s.accent}</span>
        <Swatches label={s.accent} brand value={look.accent ?? "plumari"} onChange={(accent) => patch({ accent })} />
      </div>
      <div className="flex flex-col">
        <Checkbox label={s.contrast} checked={look.contrast === "more"} onChange={(e) => patch({ contrast: e.target.checked ? "more" : "normal" })} />
        <Checkbox label={s.motion} checked={look.motion === "less"} onChange={(e) => patch({ motion: e.target.checked ? "less" : "system" })} />
      </div>
    </div>
  );
}

function KeysEditor({ s }: { s: S }) {
  const { lang } = useLang();
  const p = PS[lang];
  const [keys] = useKeys();
  const [extra, setExtra] = useState<string[]>([]);
  const names: Record<PlatformCommand, string> = { undo: p.undo, redo: p.redo, new: p.newDoc, open: p.open, export: p.export, version: p.saveVersion, share: p.share, tray: p.send, focus: p.focus, keys: p.keys };
  const open = [...new Set([...Object.keys(keys.open ?? {}), ...extra])].filter(toolById);
  const row = "flex min-h-11 items-center justify-between gap-4 border-b border-line py-1 text-[15px] last:border-b-0";
  return (
    <div className="grid gap-8 xl:grid-cols-2">
      <div>
        <h3 className="mb-1 font-semibold">{s.keysOpen}</h3>
        <p className="mb-2 text-sm text-muted">{s.keysOpenLead}</p>
        <ul>
          {open.map((id) => {
            const name = toolById(id)!.name[lang];
            return <li key={id} className={row}><span>{name}</span><KeyRecorder kind="open" id={id} label={name} /></li>;
          })}
        </ul>
        <div className="mt-3"><ToolSelect label={s.addTool} skip={open} onPick={(id) => setExtra((x) => [...x, id])} /></div>
      </div>
      <div>
        <h3 className="mb-1 font-semibold">{s.keysAll}</h3>
        <ul>
          {(Object.keys(PLATFORM_KEYS) as PlatformCommand[]).map((id) => (
            <li key={id} className={row}><span>{names[id]}</span><KeyRecorder id={id} label={names[id]} fallback={PLATFORM_KEYS[id]} /></li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function AppsList({ s }: { s: S }) {
  const { lang } = useLang();
  const defaults = usePrefGroup<unknown>("default:");
  const presets = usePrefGroup<Preset<unknown>[]>("presets:").filter((x) => x.value.length);
  const ids = [...new Set([...defaults.map((d) => d.id), ...presets.map((d) => d.id)])].filter((id) => appById(id));
  if (!ids.length) return <p className="text-[15px] text-muted">{s.appsEmpty}</p>;
  const chip = "inline-flex h-9 items-center gap-1 rounded-sm border border-line pr-1 pl-3 text-sm";
  const x = (label: string, run: () => void) => <button type="button" aria-label={`${s.del}: ${label}`} title={s.del} onClick={run} className="inline-flex size-7 items-center justify-center rounded-[6px] text-muted hover:bg-surface-2 hover:text-ink"><X size={14} /></button>;
  return (
    <ul className="rounded-md border border-line">
      {ids.map((id) => {
        const a = appById(id)!;
        const ps = presets.find((q) => q.id === id)?.value ?? [];
        return (
          <li key={id} data-cat={a.cat} className="flex flex-wrap items-center gap-3 border-b border-line p-4 last:border-b-0">
            <Emblem cat={a.cat} size={32} />
            <span className="font-semibold">{a.name[lang]}</span>
            <span className="flex flex-1 flex-wrap gap-2">
              {defaults.some((d) => d.id === id) && <span className={chip}>{s.appDefault}{x(s.appDefault, () => removePref(defaultKey(id)))}</span>}
              {ps.map((q) => <span key={q.name} className={chip}>{q.name}{x(q.name, () => writePref(`presets:${id}`, ps.filter((y) => y.name !== q.name)))}</span>)}
            </span>
            <Button asChild size="sm"><Link href={appHref(lang, a)}>{s.openApp}</Link></Button>
          </li>
        );
      })}
    </ul>
  );
}

function Profiles({ s }: { s: S }) {
  const { list, active } = useProfiles();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [copy, setCopy] = useState(true);
  return (
    <div className="flex flex-col gap-4">
      <ul className="rounded-md border border-line">
        {list.map((p) => (
          <li key={p.id} data-cat={p.cat} className="flex flex-wrap items-center gap-3 border-b border-line p-4 last:border-b-0">
            <span aria-hidden className="size-3 rounded-full bg-cat-solid" />
            {p.id === active.id ? (
              <>
                <Input aria-label={s.profName} value={p.name} placeholder={s.standard} maxLength={40} onChange={(e) => updateProfile(p.id, { name: e.target.value })} className="h-10 min-w-[140px] flex-1" />
                <Swatches label={`${s.colColor}: ${p.name || s.standard}`} value={p.cat} onChange={(cat) => updateProfile(p.id, { cat: cat as CatId })} />
                <span className="text-sm font-semibold text-ok">{s.current}</span>
              </>
            ) : (
              <>
                <span className="mr-auto font-medium">{p.name || s.standard}</span>
                <Button size="sm" onClick={() => switchProfile(p.id)}>{s.use}<span className="sr-only">: {p.name || s.standard}</span></Button>
              </>
            )}
            {p.id !== MAIN && <DangerButton label={s.del} sure={s.sure} onConfirm={() => deleteProfile(p.id)} />}
          </li>
        ))}
      </ul>
      {adding ? (
        <form className="flex flex-col gap-3 rounded-md border border-line p-4" onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          createProfile(name.trim(), CATEGORIES[list.length % CATEGORIES.length].id, copy);
          setAdding(false);
          setName("");
        }}>
          <Field label={s.colName} htmlFor="new-profile"><Input id="new-profile" autoFocus value={name} maxLength={40} onChange={(e) => setName(e.target.value)} /></Field>
          <Checkbox label={s.profCopy} checked={copy} onChange={(e) => setCopy(e.target.checked)} />
          <div><Button variant="primary" type="submit" disabled={!name.trim()}>{s.create}</Button></div>
        </form>
      ) : (
        <div><Button onClick={() => setAdding(true)}><Plus size={16} aria-hidden />{s.profNew}</Button></div>
      )}
    </div>
  );
}
