/**
 * Copies the tools and the design from the web app next door into web/.
 * Only what the app needs: no server, no legal pages, no operator details (lib/site.ts).
 * Never edit files in web/ by hand, the next sync replaces them.
 */
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const from = resolve(process.argv[2] ?? join(root, "../plumari"));
const to = join(root, "web");
if (!existsSync(join(from, "src/lib/catalog.ts"))) throw new Error(`No web app at ${from}`);

const PARTS = [
  "apps",
  "platform",
  "components/brand",
  "components/ui",
  "components/tool",
  "components/providers",
  "components/hero/hero-state.tsx",
  "components/search",
  "components/cards",
  "tools/_shared.tsx",
  "lib/catalog.ts",
  "lib/color.ts",
  "lib/csv.ts",
  "lib/dict.ts",
  "lib/i18n.ts",
  "lib/number.ts",
  "lib/photo-meta.ts",
  "lib/search-words.ts",
  "lib/slugs.ts",
  "lib/utils.ts",
  "app/globals.css",
  "content/how.ts",
];
// The network lock and its meter belong to the website and its offline worker. This app is kept off the network by
// the rules in src-tauri/tauri.conf.json and at_home() in src-tauri/src/lib.rs instead.
const skip = /\.test\.tsx?$|__snapshots__|sw-register|platform[\\/](?:network\.ts|privacy-meter\.tsx)$/;

rmSync(to, { recursive: true, force: true });
for (const p of PARTS) {
  const src = join(from, "src", p);
  if (!existsSync(src)) throw new Error(`Missing in the web app: ${p}`);
  mkdirSync(dirname(join(to, p)), { recursive: true });
  cpSync(src, join(to, p), { recursive: true, filter: (f) => !skip.test(f) });
}

// Nothing private may slip in with a later change of the web app.
const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
const bad = walk(to).filter((f) => /\.(ts|tsx|css)$/.test(f) && /from "@\/lib\/site"|OPERATOR\b/.test(readFileSync(f, "utf8")));
if (bad.length) {
  rmSync(to, { recursive: true, force: true });
  throw new Error(`These files use the operator details and must not be copied:\n${bad.join("\n")}`);
}
// Share links point to a website the app does not need, so their buttons stay hidden for now.
let code = "";
const patch = (a, b) => {
  if (code.split(a).length !== 2) throw new Error(`The web app changed, please adjust: ${a}`);
  code = code.replace(a, () => b);
};
const frame = join(to, "platform/app-frame.tsx");
code = readFileSync(frame, "utf8");
patch("const LINKS = true as boolean;", "const LINKS = false as boolean;");
// Files from the start page or the quick window begin a document of their own, or they would join yesterday's pile.
patch('if (!st && list[0].mode === "scan" && docs.active.updated > 0) docs.store.newDoc();', 'if (!st && (list[0].mode === "scan" || list[0].fresh) && docs.active.updated > 0) {\n        docs.store.newDoc();\n        if (list[0].fresh) blank = docs.store.get().active.id;\n      }');
patch('<div className="flex min-h-12 flex-wrap items-center gap-1 rounded-md border', '<div className="doc-bar flex min-h-12 flex-wrap items-center gap-1 rounded-md border');
writeFileSync(frame, code);
const hand = join(to, "platform/handoff.ts");
code = readFileSync(hand, "utf8");
patch("blob?: Blob; mode?: string };", "blob?: Blob; mode?: string; fresh?: boolean };");
writeFileSync(hand, code);

// Versions up to 0.1.3 stored each file as it is, without the record around it. Those stay readable.
const files = join(to, "platform/files-store.ts");
code = readFileSync(files, "utf8");
patch("type Stored = {", "type Old = Blob;\ntype Stored = {");
patch("function read(st: Stored | undefined): Blob {", "function read(st: Stored | Old | undefined): Blob {\n  if (st instanceof Blob) return st;");
patch("return run<Stored | undefined>(", "return run<Stored | Old | undefined>(");
patch("const st = await run<Stored | undefined>(", "const st = await run<Stored | Old | undefined>(");
patch("if (!st || now - st.at > GRACE) {", "if (!st || st instanceof Blob || now - st.at > GRACE) {");
writeFileSync(files, code);
// Chrome writes /ColorTransform 0 beside a picture, where it means nothing. Only the one in DecodeParms counts.
const small = join(to, "apps/pdf/shrink.ts");
code = readFileSync(small, "utf8");
patch('if (num(parms(d, list.length - 1) ?? d, "ColorTransform") === 0) continue;', 'const how = parms(d, list.length - 1);\n      if (how && num(how, "ColorTransform") === 0) continue;');
patch('d.delete(N("DecodeParms"));\n        d.set(N("Width")', 'd.delete(N("DecodeParms"));\n        d.delete(N("ColorTransform"));\n        d.set(N("Width")');
writeFileSync(small, code);

// Papers have a mode of their own (src/science), which uses the checks from here. This app keeps the plain texts.
const edit = (file, ...changes) => {
  const path = join(to, file);
  code = readFileSync(path, "utf8");
  for (const [a, b] of changes) patch(a, b);
  writeFileSync(path, code);
};
const line = (file, re) => {
  const m = re.exec(readFileSync(join(to, file), "utf8"));
  if (!m) throw new Error(`The web app changed, please adjust: ${re}`);
  return m[0];
};
edit("apps/write/app.tsx",
  ["type St = {", "export type St = {"],
  ["const initial = (", "export const initial = ("],
  ["const migrate = (", "export const migrate = ("],
  ['import { analyse, markdown, scoreLabel } from "./text";\n', 'import { analyse, markdown, scoreLabel } from "./text";\nimport { useKind } from "~/science/papers";\n'],
  ['import { useDocuments, useEntryMode } from "@/platform/documents";', 'import { useDocuments } from "@/platform/documents";'],
  ["  const docs = useDocuments<St>(", "  const every = useDocuments<St>("],
  ["  useEntryMode(docs, entry);", `  const docs = useKind(every, "count");
  // Whoever came for one of the checks finds it open, once.
  const came = useRef(false);
  useEffect(() => {
    if (!docs.ready || came.current || docs.active.state.mode !== "count") return;
    came.current = true;
    const at = WAY[entry ?? ""];
    if (at && !docs.store.get().fromShare) docs.store.setQuiet((o) => ({ ...o, ...at }));
  }, [docs, entry]);`],
  // A plain text stays one, whatever is looked at: only the view and the check change, never the mode.
  ['import { useDeferredValue, useMemo, useState } from "react";', 'import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";'],
  ['type View = "write" | "analyse" | "preview";', 'type View = "write" | "analyse" | "preview" | "cite" | "formula";'],
  ['type Check = "general" | "academic" | "shorten" | "format";', `type Check = "general" | "style" | "rules" | "shorten" | "format";
const CHECKS: Check[] = ["general", "style", "rules", "shorten", "format"];
const WAY: Record<string, Partial<St>> = { cite: { view: "cite" }, formula: { view: "formula" }, shorten: { view: "analyse", check: "shorten" }, format: { view: "analyse", check: "format" } };
/** What is on the screen, in the words of the modes. */
const shownMode = (x: St): Mode => {
  if (x.mode !== "count") return x.mode;
  if (x.view === "cite" || x.view === "formula") return x.view;
  if (x.view !== "analyse" || !x.check || x.check === "general") return "count";
  return x.check === "style" || x.check === "rules" ? "academic" : x.check;
};`],
  ["mode: Mode; tex: string; view: View;", "mode: Mode; tex: string; view: View; check?: Check;"],
  ['view: oneOf(o.view, ["write", "analyse", "preview"], "write")', 'view: oneOf<View>(o.view, ["write", "analyse", "preview", "cite", "formula"], "write"), check: oneOf(o.check, CHECKS, "general")'],
  ['initial(oneOf<Mode>(entry, MODES, "count"))', "initial()"],
  ["  const st = docs.active.state;\n", "  const kept = docs.active.state;\n  const st = { ...kept, mode: shownMode(kept) };\n"],
  ['focuses: { general: "Readability", academic: "Academic style", shorten: "Shorten", format: "Formatting" }', 'focuses: { general: "Readability", style: "Style", rules: "Your own rules", shorten: "Shorten", format: "Formatting" }'],
  ['focuses: { general: "Lesbarkeit", academic: "Wissenschaftlicher Stil", shorten: "Kürzen", format: "Formatierung" }', 'focuses: { general: "Lesbarkeit", style: "Stil", rules: "Eigene Regeln", shorten: "Kürzen", format: "Formatierung" }'],
  [line("apps/write/app.tsx", / {2}const analysing = [^\n]*\n/), ""],
  [line("apps/write/app.tsx", /<Segmented label=\{s\.view\}[^\n]*\n[^\n]*analysing && <Segmented[^\n]*/), `<Segmented label={s.view} value={st.view} onChange={(v) => patch({ view: v as View })} options={Object.entries(s.views).map(([value, label]) => ({ value, label }))} />
          {st.view === "analyse" && <Segmented size="sm" label={s.focus} value={st.check ?? "general"} onChange={(v) => patch({ check: v as Check })} options={CHECKS.map((value) => ({ value, label: s.focuses[value] }))} />}`],
  ["<AcademicView value={st.text}", '<AcademicView only={st.check === "rules" ? "rules" : "style"} value={st.text}'],
  ['docs.store.newDoc({ ...initial("format"), file: own }', 'docs.store.newDoc({ ...initial(), ...WAY.format, file: own }'],
  ['docs.store.newDoc({ ...initial("formula"), tex:', 'docs.store.newDoc({ ...initial(), ...WAY.formula, tex:'],
  ['docs.store.set((o) => ({ ...o, mode: "cite", sources:', 'docs.store.set((o) => ({ ...o, ...WAY.cite, sources:'],
  ['docs.store.newDoc({ ...initial("cite"), sources: got }', 'docs.store.newDoc({ ...initial(), ...WAY.cite, sources: got }'],
  ["share={() => ({ ...st, file: undefined })}", "share={() => ({ ...kept, file: undefined })}"],
  ["shareSettings={() => ({ mode: st.mode, view: st.view,", "shareSettings={() => ({ mode: kept.mode, view: st.view, check: st.check,"],
  ['x.mode === "format" ? x.file?', 'shownMode(x) === "format" ? x.file?'],
  ['x.mode === "cite" ? s.views.cite : x.mode === "formula" ?', 'shownMode(x) === "cite" ? s.views.cite : shownMode(x) === "formula" ?'],
);
// The parts of the checks that the desk puts together in its own way.
edit("apps/write/academic-view.tsx",
  ["const S = {", "export const S = {"],
  ["const LOOK: Record<Kind, string> = {", "export const LOOK: Record<Kind, string> = {"],
  ["function Group({", "export function Group({"],
  // One of its parts alone, for texts of any kind.
  ["const PROBLEMS: Kind[]", `/** What counts in every text, not only in papers. */
const EVERY: Kind[] = ["casual", "vague", "short"];
const NO_RULES: OwnRule[] = [];
const ALONE = {
  en: {
    style: { title: "Style", empty: "Paste your text here to see what sounds too casual or vague.", note: "These are hints from word lists on this device, not a grade. Quotes are left out." },
    rules: { title: "Your own rules", empty: "Paste your text here. plumari then checks it against your rules.", note: "Decide what plumari looks out for in your text." },
  },
  de: {
    style: { title: "Stil", empty: "Füge hier deinen Text ein, dann siehst du, was umgangssprachlich oder ungenau klingt.", note: "Das sind Hinweise aus Wortlisten auf deinem Gerät, keine Bewertung. Zitate bleiben außen vor." },
    rules: { title: "Eigene Regeln", empty: "Füge hier deinen Text ein, dann prüft plumari ihn nach deinen Regeln.", note: "Leg fest, worauf plumari in deinem Text achten soll." },
  },
};
const PROBLEMS: Kind[]`],
  ["export function AcademicView({ value, text, lang, rules, onText, onRules }: {", 'export function AcademicView({ only, value, text, lang, rules: given, onText, onRules }: { only?: "style" | "rules";'],
  ["  const r = useMemo(() => check(text, lang), [text, lang]);\n", `  const alone = only && ALONE[lang][only];
  const rules = only === "style" ? NO_RULES : given;
  const r = useMemo(() => {
    const all = check(text, lang);
    return only ? { ...all, marks: only === "rules" ? [] : all.marks.filter((h) => EVERY.includes(h.kind)) } : all;
  }, [text, lang, only]);\n`],
  ['id="w-academic" box={box} title={s.title}', 'id="w-academic" box={box} title={alone?.title ?? s.title}'],
  ["placeholder={s.empty}", "placeholder={alone?.empty ?? s.empty}"],
  ['{!empty && <div role="status"', '{!empty && !only && <div role="status"'],
  ["        {mine}\n", '        {only === "rules" && !rules.length && <p className="text-sm text-muted">{alone?.note}</p>}\n        {only !== "style" && mine}\n'],
  ['{!empty && !groups.some((g) => g.kind !== "term" && g.kind !== "person") && r.verdict !== "short" &&', '{!empty && only !== "rules" && !groups.some((g) => g.kind !== "term" && g.kind !== "person") && (only || r.verdict !== "short") &&'],
  ['{!empty && <p className="text-[13px] text-muted">{s.note}</p>}', '{!empty && only !== "rules" && <p className="text-[13px] text-muted">{alone?.note ?? s.note}</p>}'],
);
const lines = line("apps/write/shorten-view.tsx", / {2}const lines = \(part: Part\) => \{[\s\S]*?\n {2}\};\n/);
edit("apps/write/shorten-view.tsx",
  ["const S = {", "export const S = {"],
  ["const PARTS: Part[]", "export const PARTS: Part[]"],
  ["const LOOK: Record<Part, string> = {", "export const LOOK: Record<Part, string> = {"],
  ["function Section({", "export function Section({"],
  [lines, "  const lines = (part: Part) => linesOf(r, part);\n"],
  ["export function ShortenView({", `export function linesOf(r: ReturnType<typeof shorten>, part: Part) {\n${lines.split("\n").slice(1, -2).map((l) => l.replace(/^ {2}/, "")).join("\n")}\n}\n\nexport function ShortenView({`],
);
edit("apps/write/format-view.tsx",
  ["zum Beispiel von der Seite deiner Hochschule.", "zum Beispiel von deiner Hochschule oder deiner Firma."],
  ["for example from the website of your university.", "for example from your university or your company."],
  ["or write or paste a text under Write. It is then checked here.", "or write or paste a text. It is then checked here."],
  ['ownText: "Your text from Write"', 'ownText: "Your text"'],
  ["oder schreib oder füg einen Text unter „Schreiben“ ein, dann wird er hier geprüft.", "oder schreib oder füg einen Text ein, dann wird er hier geprüft."],
  ["ownText: \"Dein Text aus „Schreiben“\"", 'ownText: "Dein Text"'],
  ["Schriftart Times New Roman 12 pt, Zeilenabstand 1,5, Seitenränder 2,5 cm, Blocksatz, Fußnoten 10 pt …", "Schriftart Times New Roman 12 pt, Zeilenabstand 1,5, Blocksatz. Formeln müssen zentriert sein …"],
  ["Font Times New Roman 12 pt, line spacing 1.5, margins 2.5 cm, justified, footnotes 10 pt …", "Times New Roman 12 pt, line spacing 1.5, justified. Formulas must be centred …"],
);
// The open documents can stand somewhere else, and something else in their place.
const tabs = line("platform/app-frame.tsx", / {8}<div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto[\s\S]*?<Plus size=\{18\} \/>\n {10}<\/Button>\n {8}<\/div>\n/);
edit("platform/app-frame.tsx",
  ['import { usePathname, useRouter } from "next/navigation";', 'import { usePathname, useRouter } from "next/navigation";\nimport { createPortal } from "react-dom";'],
  ["  raw = false,\n  children,\n}: {", "  raw = false,\n  tabsIn,\n  bar,\n  children,\n}: {\n  /** where the open documents are listed instead of the bar; null while that place is not there yet */\n  tabsIn?: HTMLElement | null;\n  bar?: React.ReactNode;"],
  [tabs, `        {tabsIn === undefined ? tabs : <div className="flex min-w-0 flex-1 items-center">{tabsIn && createPortal(tabs, tabsIn)}{bar}</div>}\n`],
  ["  const title = (d: (typeof list)[number]) => docTitle(d, autoTitle, p.untitled);\n", `  const title = (d: (typeof list)[number]) => docTitle(d, autoTitle, p.untitled);\n  const tabs = (\n${tabs.replace(/^ {4}/gm, "")}  );\n`],
);
// "Weitermachen" leads a paper back to its desk instead of the plain texts.
edit("platform/continue-section.tsx",
  ['import { writePref } from "./prefs";', 'import { writePref } from "./prefs";\nimport { isPaper, paperHref } from "~/science/papers";'],
  ["href={appHref(lang, a)}", 'href={d.app === "write" && isPaper(d.state as { mode: string }) ? paperHref(lang) : appHref(lang, a)}'],
);
// What the new place holds is one way in, not four.
edit("platform/areas.ts",
  [/ {10}t\("formula", [^\n]*\n/.exec(readFileSync(join(to, "platform/areas.ts"), "utf8"))[0], ""],
  [/ {10}t\("format", [^\n]*\n {10}t\("sources", [^\n]*\n {10}t\("academic", [^\n]*\n/.exec(readFileSync(join(to, "platform/areas.ts"), "utf8"))[0], '          t("academic", "Eine Arbeit prüfen, kürzen und belegen", "Check, shorten and reference a paper", "academic-style", { words: "wissenschaft wissenschaftlich schreiben hausarbeit seminararbeit bachelorarbeit masterarbeit protokoll abgabe thesis academic writing paper" }),\n'],
);

edit("platform/areas-view.tsx",
  ["export function AreaRow() {", "export function AreaRow({ children }: { children?: React.ReactNode }) {"],
  ["        </Link>\n      ))}\n    </nav>", "        </Link>\n      ))}\n      {children}\n    </nav>"],
);

// The reader for PDFs has to be the same version as the package.
cpSync(join(root, "node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs"), join(root, "public/vendor/pdf.worker.min.mjs"));

// The same words, but for a program instead of a website.
const WORDS = [
  ["in diesem Browser", "auf diesem Gerät"],
  ["in deinem Browser", "auf deinem Gerät"],
  ["Dieser Browser", "Dieses Gerät"],
  ["im Browser", "auf dem Gerät"],
  ["in this browser", "on this device"],
  ["in your browser", "on your device"],
  ["This browser", "This device"],
  ["Browser-Speicher", "Speicher"],
  ["The browser storage", "The storage"],
  ["Der Browser hat das Kopieren", "Das System hat das Kopieren"],
  ["The browser did not allow", "The system did not allow"],
  ["bevor du die Seite schließt", "bevor du plumari schließt"],
  ["before you close this page", "before you close plumari"],
  ["Zufallsgenerator deines Browsers", "Zufallsgenerator deines Geräts"],
  ["your browser's secure", "your device's secure"],
  ["Dein Browser kann", "Dein Gerät kann"],
  ["Your browser cannot", "Your device cannot"],
  ["wenn der Tab im Hintergrund ist", "wenn plumari im Hintergrund ist"],
  ["when the tab is in the background", "when plumari is in the background"],
  ["Lass diesen Tab offen, damit plumari klingeln kann.", "plumari klingelt auch, wenn du das Fenster schließt. Nur beenden darfst du es nicht."],
  ["Keep this tab open so that plumari can ring.", "plumari rings even when you close the window. Just do not quit it."],
];
for (const f of walk(to).filter((f) => /\.(ts|tsx)$/.test(f))) {
  const old = readFileSync(f, "utf8");
  const neu = WORDS.reduce((t, [a, b]) => t.replaceAll(a, b), old);
  if (neu !== old) writeFileSync(f, neu);
}
console.log(`Copied ${walk(to).length} files.`);
