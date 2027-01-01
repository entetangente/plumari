import { lazy, Suspense, useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { ArrowLeft, ChevronRight, CircleHelp, FileText, FlaskConical, Settings2, ShieldCheck } from "lucide-react";
import { Dialog } from "radix-ui";
import { useLang } from "@/components/providers/lang";
import { useFavorites } from "@/components/providers/favorites";
import { Emblem } from "@/components/brand/emblem";
import { FavButton } from "@/components/tool/fav-button";
import { SearchDialog } from "@/components/search/search-dialog";
import { CATEGORIES, appForTool, toolById, toolHref, type CatId, type Tool } from "@/lib/catalog";
import { toolIdFromSlug } from "@/lib/slugs";
import { cn } from "@/lib/utils";
import { TOOL_HOW } from "@/content/how";
import { areaBySlug, AREAS } from "@/platform/areas";
import { AreaPage, areaHref, AreaRow, takeTask } from "@/platform/areas-view";
import { useCommands } from "@/platform/commands";
import { ContinueSection } from "@/platform/continue-section";
import { AppErrorBoundary } from "@/platform/error-boundary";
import { FlowCommands, FlowsSection } from "@/platform/flows-section";
import Link from "next/link";
import { Catcher, type Target } from "~/catcher";
import { Help } from "~/help";
import { Idea } from "~/idea";
import { Intro } from "~/intro";
import { LiveBird } from "~/live-bird";
import { BIRD, native, reveal, type Handover } from "~/native";
import { openTarget } from "~/open";
import { WindowButtons } from "~/window-buttons";
import { Welcome } from "~/welcome";
import { SCIENCE, door, isScience, placeDesc, placeName, placesInCat } from "~/places";
import { Wing } from "~/wing";
import { push, usePlace } from "~/router";
import { Settings } from "~/settings";
import { S, family } from "~/strings";
import { S as PAPERS } from "~/science/strings";
import { HOME, subjectAt, subjectHref, SUBJECTS, type SubjectId, type Tab } from "~/science/subjects";
import { APP_VIEWS } from "~/tools";
import { TEST } from "~/look";
import { installNow, later, useUpdate } from "~/updates";
import { receiveFiles } from "~/parcel";
import { watchOpened } from "~/opened";

const ScienceApp = lazy(() => import("~/science/app"));
const SubjectPage = lazy(() => import("~/science/subject"));

export function Shell() {
  const { lang } = useLang();
  const s = S[lang];
  const { path, search, n } = usePlace();
  const [, first, second] = path.split("/").filter(Boolean);
  const area = second && (first === "bereich" || first === "area") ? areaBySlug(second) : undefined;
  const tool = second && !area ? toolById(toolIdFromSlug(second)) : undefined;
  const paper = !!tool && isScience(tool);
  const home = tool && HOME[tool.id];
  const subject = home?.id ?? subjectAt(first, second)?.id;
  const tab = home?.tab ?? (new URLSearchParams(search).get("tab") as Tab | null) ?? undefined;
  const science = paper || !!subject;

  useEffect(() => {
    if (!native) return;
    const off = [
      listen<Handover>("handover", async ({ payload: p }) => {
        const files = p.parcel ? await receiveFiles(p.parcel).catch(() => []) : [];
        openTarget({ tool: p.tool, mode: p.mode ?? undefined, text: p.text ?? "", mime: p.mime ?? "text/plain", files }, lang);
      }),
      listen<string>("go", ({ payload }) => push(`/${lang}/${payload}`)),
    ];
    return () => off.forEach((f) => f.then((x) => x()));
  }, [lang]);

  useEffect(() => watchOpened(() => push(`/${lang}`)), [lang]);

  // A file dropped beside the target must not replace the app with its content.
  useEffect(() => {
    const stop = (e: DragEvent) => e.preventDefault();
    window.addEventListener("dragover", stop);
    window.addEventListener("drop", stop);
    return () => {
      window.removeEventListener("dragover", stop);
      window.removeEventListener("drop", stop);
    };
  }, []);

  useCommands([
    { id: "app-home", label: s.home, keys: "mod+1", run: () => push(`/${lang}`) },
    ...AREAS.map((a) => ({ id: `app-area-${a.id}`, label: a.title[lang], run: () => push(areaHref(lang, a)) })),
    ...SUBJECTS.map((x) => ({ id: `app-subject-${x.id}`, label: `${placeName(SCIENCE, lang)}: ${x.name[lang]}`, run: () => push(subjectHref(lang, x.id)) })),
    { id: "app-help", label: s.help.title, run: () => push(`/${lang}/help`) },
    { id: "app-idea", label: s.idea.title, run: () => push(`/${lang}/idea`) },
    { id: "app-settings", label: s.settings, keys: "mod+,", run: () => push(`/${lang}/settings`) },
  ]);

  return (
    <div data-mode={science ? "science" : undefined} className="app-shell grid h-dvh grid-cols-[228px_minmax(0,1fr)] overflow-hidden">
      {science ? <PaperRail tool={paper ? tool : SCIENCE} subject={subject} /> : <Rail tool={tool} place={first} />}
      <main id="main" tabIndex={-1} className="relative overflow-x-hidden overflow-y-auto outline-none">
        <div data-tauri-drag-region className="page-top absolute inset-x-0 top-0 z-10 h-7" />
        {subject ? <SubjectView key={`${subject}-${n}`} id={subject} tab={tab} /> : paper ? <PaperView key={`${tool.id}-${n}`} tool={tool} /> : tool ? <ToolView key={`${tool.id}-${n}`} tool={tool} /> : area ? <AreaPage key={area.id} area={area} ideaHref={`/${lang}/idea`} /> : first === "settings" ? <Settings /> : first === "idea" ? <Idea /> : first === "help" ? <Help key={n} /> : first ? <Lost /> : <Nest />}
      </main>
      <FlowCommands />
      <SavedNote />
      <UpdateNote />
      <Welcome />
      <Intro />
      <WindowButtons />
    </div>
  );
}

function Lost() {
  const { lang } = useLang();
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4">
      <LiveBird size={72} />
      <p className="font-semibold">{S[lang].notFound}</p>
      <Link href={`/${lang}`} className="font-semibold text-primary underline-offset-4 hover:underline">{S[lang].back}</Link>
    </div>
  );
}

function Nest() {
  const { lang } = useLang();
  const [feather, setFeather] = useState<CatId | null>(null);
  return (
    <div className="nest-page relative isolate flex min-h-full flex-col gap-11 pt-14 pb-16">
      <div aria-hidden className="bg-glow bg-glow-hero nest-glow" />
      <div className="mx-auto w-full max-w-[940px] px-8">
        <Catcher feather={feather} onOpen={(t: Target) => openTarget(t, lang)} />
      </div>
      <div className="nest-rest -mt-5 mx-auto w-full max-w-[940px] px-8"><AreaRow>
          <Link href={toolHref(lang, SCIENCE)} className="inline-flex h-10 items-center rounded-[12px_0_12px_12px] border border-line bg-surface px-4 text-[15px] font-semibold transition-colors hover:border-primary hover:text-primary">{placeName(SCIENCE, lang)}</Link>
        </AreaRow></div>
      <div className="nest-rest mx-auto w-full max-w-[940px] px-8"><Wing onFeather={setFeather} /></div>
      <div className="nest-rest nest-more flex flex-col gap-12">
        <ContinueSection />
        <FlowsSection />
      </div>
    </div>
  );
}

function ToolView({ tool }: { tool: Tool }) {
  const { lang } = useLang();
  const s = S[lang];
  const app = appForTool(tool.id);
  // Whoever came for a task reads that task, and the name of the tool below it.
  const [task] = useState(() => takeTask(tool.id));
  const View = app && APP_VIEWS[app.app.id];
  const { isFav } = useFavorites();
  return (
    <div data-cat={tool.cat} className="tool-page min-h-full">
      <header className="tool-chrome tool-head flex items-center gap-4 px-7 pt-9 pb-4">
        <Emblem cat={tool.cat} size={42} />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[23px] leading-tight font-bold">{task ? task.text[lang] : placeName(tool, lang)}</h1>
          <p className="truncate text-[14px] text-muted">{task ? placeName(tool, lang) : placeDesc(tool, lang)}</p>
        </div>
        <How cat={tool.cat} steps={TOOL_HOW[tool.id]?.[lang] ?? []}>
          <button type="button" aria-label={s.how} title={s.how} className="inline-flex size-10 items-center justify-center rounded-[10px] text-muted hover:bg-surface hover:text-ink"><CircleHelp size={18} /></button>
        </How>
        {/* Pins the whole app. A single tab pinned earlier can still be let go here. */}
        <FavButton id={isFav(tool.id) ? tool.id : door(tool).id} />
      </header>
      <section aria-label={tool.name[lang]} data-tool-root className="tool-work px-7 pt-1 pb-10">
        <AppErrorBoundary app={app?.app.id}>
          <Suspense fallback={<div aria-busy="true" className="h-[70vh]" />}>{View ? <View mode={app.mode} /> : null}</Suspense>
        </AppErrorBoundary>
      </section>
    </div>
  );
}

function How({ cat, steps, children }: { cat: CatId; steps: string[]; children: React.ReactNode }) {
  const { lang, t } = useLang();
  const s = S[lang];
  return (
    <Dialog.Root>
      <Dialog.Trigger asChild>{children}</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="overlay-fade fixed inset-0 z-50 bg-[#0b0918]/45" />
        <Dialog.Content data-cat={cat} aria-describedby={undefined} className="dialog-pop fixed top-[14vh] left-1/2 z-50 w-[min(520px,calc(100vw-32px))] -translate-x-1/2 rounded-[24px_0_24px_24px] border border-line bg-surface p-7 shadow-lg">
          <Dialog.Title className="mb-4 text-xl font-bold">{s.how}</Dialog.Title>
          <ol className="flex flex-col gap-3">
            {steps.map((step, i) => (
              <li key={i} className="flex gap-3 text-[15px] leading-relaxed"><span aria-hidden className="tile-shape inline-flex size-6 shrink-0 items-center justify-center bg-cat-tint text-[13px] font-bold text-cat">{i + 1}</span>{step}</li>
            ))}
          </ol>
          <p className="mt-6 flex items-center gap-1.5 text-[13px] font-medium text-ok"><ShieldCheck size={15} aria-hidden />{s.local}</p>
          <Dialog.Close className="mt-4 h-10 w-full rounded-sm bg-ink font-semibold text-bg">{t.nav.close}</Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function PaperView({ tool }: { tool: Tool }) {
  const { lang } = useLang();
  return (
    <div data-cat={tool.cat} className="tool-page min-h-full">
      <section aria-label={placeName(tool, lang)} data-tool-root className="tool-work px-7 pt-8 pb-8">
        <AppErrorBoundary app="write">
          <Suspense fallback={<div aria-busy="true" className="h-[70vh]" />}><ScienceApp mode={appForTool(tool.id)!.mode} /></Suspense>
        </AppErrorBoundary>
      </section>
    </div>
  );
}

function SubjectView({ id, tab }: { id: SubjectId; tab?: Tab }) {
  const { lang } = useLang();
  return (
    <div data-cat={SCIENCE.cat} className="tool-page min-h-full">
      <section aria-label={SUBJECTS.find((x) => x.id === id)!.name[lang]} data-tool-root className="tool-work px-7 pt-8 pb-8">
        <AppErrorBoundary app="science">
          <Suspense fallback={<div aria-busy="true" className="h-[70vh]" />}><SubjectPage id={id} start={tab} /></Suspense>
        </AppErrorBoundary>
      </section>
    </div>
  );
}

/** In the science mode the rail holds the subjects, the papers and the way back, and nothing else. */
function PaperRail({ tool, subject }: { tool: Tool; subject?: SubjectId }) {
  const { lang } = useLang();
  const s = PAPERS[lang];
  const { isFav } = useFavorites();
  return (
    <aside data-cat={tool.cat} className="rail paper-rail flex min-h-0 flex-col border-r border-line">
      <div data-tauri-drag-region className="rail-top h-[46px] shrink-0" />
      <div className="px-3">
        <Link href={`/${lang}`} className="flex h-10 items-center gap-2 rounded-sm px-2 text-[14px] font-semibold text-muted hover:bg-surface-2 hover:text-ink"><ArrowLeft size={17} aria-hidden />{s.all}</Link>
        <div className="mt-3 flex items-center gap-2 px-2">
          <LiveBird size={28} lit={tool.cat} />
          <span className="min-w-0 flex-1 text-[14.5px] leading-tight font-bold tracking-[-0.01em]">{placeName(tool, lang)}</span>
          {/* Nothing needs a star here, but one from before can be let go. */}
          {isFav(tool.id) && <FavButton id={tool.id} />}
        </div>
        {/* The search has no button here, its shortcut still works. */}
        <div className="hidden"><SearchDialog /></div>
      </div>
      <nav aria-label={placeName(tool, lang)} className="mt-5 min-h-0 flex-1 overflow-y-auto px-3 pb-4">
        <p className="px-2 pb-1 text-[12px] font-semibold text-muted">{s.subjects}</p>
        <ul className="mb-5">
          {SUBJECTS.map((x) => (
            <li key={x.id}>
              <Link href={subjectHref(lang, x.id)} aria-current={x.id === subject ? "page" : undefined} className={cn("rail-tool flex h-9 items-center gap-2.5 px-2 text-[14px]", x.id === subject ? "is-on bg-cat-solid font-semibold text-white" : "text-ink")}>
                <x.icon size={17} aria-hidden className={x.id === subject ? undefined : "text-muted"} />{x.name[lang]}
              </Link>
            </li>
          ))}
        </ul>
        <p className="px-2 pb-1 text-[12px] font-semibold text-muted">{s.papers}</p>
        {subject
          ? <Link href={toolHref(lang, tool)} className="rail-tool flex h-9 items-center gap-2.5 px-2 text-[14px]"><FileText size={17} aria-hidden className="text-muted" />{s.write}</Link>
          : <div id="papers" style={{ "--new": JSON.stringify(s.untitled) } as React.CSSProperties} />}
      </nav>
      <div className="border-t border-line p-3">
        <How cat={tool.cat} steps={subject ? s.howSubjects : s.how}>
          <button type="button" className="flex h-9 w-full items-center gap-2.5 rounded-sm px-2 text-[14px] font-medium text-muted hover:bg-surface-2 hover:text-ink"><CircleHelp size={17} aria-hidden />{S[lang].how}</button>
        </How>
      </div>
    </aside>
  );
}

/** The families as one wing: one is spread open at a time, the others stay folded. */
function Rail({ tool, place }: { tool?: Tool; place?: string }) {
  const { lang } = useLang();
  const s = S[lang];
  const { favs } = useFavorites();
  // Folded by default. The family of the open tool shows only that tool until someone asks for the others.
  const [open, setOpen] = useState<CatId | null>(null);
  const current = tool?.cat;
  const pinned = favs.map(toolById).filter((t): t is Tool => !!t);
  const here = tool && door(tool);
  // What is pinned stands at the top and only there.
  const at = here && (pinned.find((t) => t.id === tool.id) ?? pinned.find((t) => t.id === here.id) ?? here);
  return (
    <aside className="rail flex min-h-0 flex-col border-r border-line">
      <div data-tauri-drag-region className="rail-top h-[46px] shrink-0" />
      <div className="px-3">
        <Link href={`/${lang}`} aria-current={!place ? "page" : undefined} className="rail-home flex h-12 items-center gap-2 px-2">
          <LiveBird size={30} lit={current} />
          <span className="text-[22px] leading-none font-bold tracking-[-0.035em]">plumari</span>
          {TEST && <span className="tile-shape ml-auto bg-cat-solid px-2 py-0.5 text-[11px] font-bold text-white" style={{ background: "#C2410C" }}>Test</span>}
        </Link>
        <div className="rail-search mt-2"><SearchDialog /></div>
      </div>
      <nav aria-label={s.search} className="mt-4 min-h-0 flex-1 overflow-y-auto px-3 pb-4">
        {pinned.length > 0 && (
          <div className="mb-3">
            <p className="px-2 pb-1 text-[12px] font-semibold text-muted">{s.pinned}</p>
            <ul>{pinned.map((t) => <RailTool key={t.id} t={t} name={door(t).id === t.id ? placeName(t, lang) : t.name[lang]} on={t.id === at?.id} dot />)}</ul>
          </div>
        )}
        {CATEGORIES.map((c) => {
          const places = placesInCat(c.id);
          const spread = open === c.id;
          const shown = spread ? places.filter((t) => !favs.includes(t.id)) : at && c.id === current && !favs.includes(at.id) ? [at] : [];
          return (
            <div key={c.id} data-cat={c.id} className="rail-family">
              <button type="button" aria-expanded={spread} onClick={() => setOpen(spread ? null : c.id)} className="flex h-10 w-full items-center gap-2.5 rounded-sm px-2 text-left text-[14px] font-semibold hover:bg-surface-2">
                <Emblem cat={c.id} size={24} />
                <span className="flex-1">{family(c.id, lang)}</span>
                <ChevronRight size={15} aria-hidden className={cn("text-subtle transition-transform duration-200", spread && "rotate-90")} />
              </button>
              {shown.length > 0 && <ul className="rail-tools mb-2 ml-[19px] border-l-2 border-cat/35 pl-2">{shown.map((t) => <RailTool key={t.id} t={t} name={placeName(t, lang)} on={t.id === at?.id} />)}</ul>}
            </div>
          );
        })}
        {!favs.includes(SCIENCE.id) && (
          <Link href={toolHref(lang, SCIENCE)} title={placeDesc(SCIENCE, lang)} className="mt-2 flex h-10 items-center gap-2.5 rounded-sm px-2 text-[14px] font-semibold hover:bg-surface-2">
            <span className="inline-flex size-6 items-center justify-center"><FlaskConical size={19} aria-hidden className="text-muted" /></span>
            {placeName(SCIENCE, lang)}
          </Link>
        )}
      </nav>
      <div className="border-t border-line p-3">
        <Link href={`/${lang}/help`} aria-current={place === "help" ? "page" : undefined} className={cn("flex h-9 items-center gap-2.5 rounded-sm px-2 text-[14px] font-medium", place === "help" || place === "idea" ? "bg-primary-soft text-primary" : "text-muted hover:bg-surface-2 hover:text-ink")}>
          <CircleHelp size={17} aria-hidden />
          {s.help.nav}
        </Link>
        <Link href={`/${lang}/settings`} aria-current={place === "settings" ? "page" : undefined} className={cn("flex h-9 items-center gap-2.5 rounded-sm px-2 text-[14px] font-medium", place === "settings" ? "bg-primary-soft text-primary" : "text-muted hover:bg-surface-2 hover:text-ink")}>
          <Settings2 size={17} aria-hidden />
          {s.settings}
        </Link>
      </div>
    </aside>
  );
}

function RailTool({ t, name, on, dot }: { t: Tool; name: string; on: boolean; dot?: boolean }) {
  const { lang } = useLang();
  return (
    <li data-cat={t.cat}>
      <Link href={toolHref(lang, t)} aria-current={on ? "page" : undefined} title={`${dot && door(t).id !== t.id ? t.desc[lang] : placeDesc(t, lang)} (${family(t.cat, lang)})`} className={cn("rail-tool flex h-8 items-center gap-2 px-2 text-[13.5px]", on ? "is-on bg-cat-solid font-semibold text-white" : "text-muted hover:text-ink")}>
        {dot && !on && <span aria-hidden className="rail-dot size-2 shrink-0 bg-cat-solid" />}
        <span className="truncate">{name}</span>
      </Link>
    </li>
  );
}

/** A new version waits. It comes with the next start by itself, so this may be sent away. */
function UpdateNote() {
  const { lang } = useLang();
  const s = S[lang];
  const u = useUpdate();
  return (
    <div role="status" className="pointer-events-none fixed right-6 bottom-6 z-40">
      {u.state === "ready" && !u.quiet && (
        <div className="saved-note pointer-events-auto flex max-w-[460px] items-center gap-3 border border-line bg-surface py-3 pr-4 pl-3 text-[14px] shadow-lg">
          <LiveBird size={34} />
          <span className="min-w-0">{s.updateReady(u.version)}</span>
          <button type="button" className="shrink-0 font-semibold text-primary underline-offset-4 hover:underline" onClick={installNow}>{s.updateNow}</button>
          <button type="button" className="shrink-0 text-muted underline-offset-4 hover:underline" onClick={later}>{s.updateLater}</button>
        </div>
      )}
    </div>
  );
}

/** Says where a saved file went, with the bird carrying it. */
function SavedNote() {
  const { lang } = useLang();
  const s = S[lang];
  const [f, setF] = useState<{ name?: string; path?: string; bad?: boolean; n: number } | null>(null);
  useEffect(() => {
    const ok = (e: Event) => {
      const d = (e as CustomEvent).detail;
      if (d.mood === "saved") setF((x) => ({ ...d, n: (x?.n ?? 0) + 1 }));
    };
    const no = () => setF((x) => ({ bad: true, n: (x?.n ?? 0) + 1 }));
    window.addEventListener(BIRD, ok);
    window.addEventListener("plumari:save-failed", no);
    return () => {
      window.removeEventListener(BIRD, ok);
      window.removeEventListener("plumari:save-failed", no);
    };
  }, []);
  useEffect(() => {
    if (!f) return;
    const t = setTimeout(() => setF(null), 6000);
    return () => clearTimeout(t);
  }, [f]);
  return (
    <div role="status" className="pointer-events-none fixed right-6 bottom-6 z-50">
      {f && (
        <div key={f.n} className="saved-note pointer-events-auto flex max-w-[420px] items-center gap-3 border border-line bg-surface py-3 pr-4 pl-3 text-[14px] shadow-lg">
          <LiveBird size={34} lit={f.bad ? null : "files"} />
          <span className="min-w-0 break-words">{f.bad ? s.saveFailed : s.saved(f.name ?? "")}</span>
          {f.path && <button type="button" className="shrink-0 font-semibold text-primary underline-offset-4 hover:underline" onClick={() => reveal(f.path!)}>{s.show}</button>}
        </div>
      )}
    </div>
  );
}
