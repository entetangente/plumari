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
const skip = /\.test\.tsx?$|__snapshots__|sw-register/;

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
patch("if (!st || now - st.at > GRACE)", "if (!st || st instanceof Blob || now - st.at > GRACE)");
writeFileSync(files, code);
// Chrome writes /ColorTransform 0 beside a picture, where it means nothing. Only the one in DecodeParms counts.
const small = join(to, "apps/pdf/shrink.ts");
code = readFileSync(small, "utf8");
patch('if (num(parms(d, list.length - 1) ?? d, "ColorTransform") === 0) continue;', 'const how = parms(d, list.length - 1);\n      if (how && num(how, "ColorTransform") === 0) continue;');
patch('d.delete(N("DecodeParms"));\n        d.set(N("Width")', 'd.delete(N("DecodeParms"));\n        d.delete(N("ColorTransform"));\n        d.set(N("Width")');
writeFileSync(small, code);

// Writing a paper is a place of its own, with one entry in the menu and everything else as tabs inside.
const edit = (file, ...changes) => {
  const path = join(to, file);
  code = readFileSync(path, "utf8");
  for (const [a, b] of changes) patch(a, b);
  writeFileSync(path, code);
};
edit("lib/catalog.ts",
  ['"text" | "design" | "everyday";', '"text" | "science" | "design" | "everyday";'],
  ['  {\n    id: "design",\n    name: "Design",', `  {
    id: "science",
    name: "Academic",
    desc: { en: "Check, shorten and reference papers.", de: "Arbeiten prüfen, kürzen und belegen." },
    long: {
      en: "Style, your own rules, formatting, references and formulas for papers and reports.",
      de: "Stil, eigene Regeln, Formatierung, Quellen und Formeln für Arbeiten und Protokolle.",
    },
  },
  {
    id: "design",
    name: "Design",`],
  ...["academic-style", "shorten-text", "citation", "format-check", "latex-formula"].map((t) => [`["${t}", "text",`, `["${t}", "science",`]),
);
edit("lib/slugs.ts", ['  design: { en: "design", de: "design" },', '  science: { en: "academic", de: "wissenschaft" },\n  design: { en: "design", de: "design" },']);
edit("components/brand/emblem.tsx", ["  design: (\n", `  science: (
    <>
      <path d="M20 11.5 H28" />
      <path d="M21.5 11.5 V20 L13.5 33.5 C12.6 35.1 13.6 36.5 15.2 36.5 H32.8 C34.4 36.5 35.4 35.1 34.5 33.5 L26.5 20 V11.5" />
      <path d="M18 28.5 H30" />
    </>
  ),
  design: (\n`]);
edit("components/brand/bird-shape.ts", ["export const BIRD_COLORS = {", 'export const BIRD_COLORS = { science: "#475569",']);
edit("apps/write/app.tsx",
  ['type Check = "general" | "academic" | "shorten" | "format";\n', ""],
  ['/** What "Prüfen" can check. All but "general" are modes, so that each can be a tool of its own; "format" works on a file. */\n', ""],
  ['focus: "Check for", focuses: { general: "Readability", academic: "Academic style",', 'focuses: { academic: "Style",'],
  ['focus: "Prüfen auf", focuses: { general: "Lesbarkeit", academic: "Wissenschaftlicher Stil",', 'focuses: { academic: "Stil",'],
  ['  const analysing = formatting || academic || shortening || (st.mode === "count" && st.view === "analyse");\n', `  // Papers have their own tabs. A document that is already being checked as one keeps them everywhere.
  const paper = (entry !== undefined && entry !== "count") || st.mode !== "count";
  const { analyse: _, cite: sources, formula: formulas, ...simple } = s.views;
  const tabs: [string, string][] = paper
    ? [["write", s.views.write], ["academic", s.focuses.academic], ["shorten", s.focuses.shorten], ["format", s.focuses.format], ["cite", sources], ["formula", formulas], ["preview", s.views.preview]]
    : [["write", simple.write], ["analyse", s.views.analyse], ["preview", simple.preview]];
`],
  [/<Segmented label=\{s\.view\}[^\n]*\n[^\n]*analysing && <Segmented[^\n]*/.exec(readFileSync(join(to, "apps/write/app.tsx"), "utf8"))[0], '<Segmented label={s.view} value={st.mode === "count" ? st.view : st.mode} onChange={(v: string) => patch(v === "write" || v === "analyse" || v === "preview" ? { mode: "count", view: v } : { mode: v as Mode })} options={tabs.map(([value, label]) => ({ value, label }))} />'],
);
// What the new place holds is one way in, not four.
edit("platform/areas.ts",
  [/ {10}t\("formula", [^\n]*\n/.exec(readFileSync(join(to, "platform/areas.ts"), "utf8"))[0], ""],
  [/ {10}t\("format", [^\n]*\n {10}t\("sources", [^\n]*\n {10}t\("academic", [^\n]*\n/.exec(readFileSync(join(to, "platform/areas.ts"), "utf8"))[0], '          t("academic", "Eine Arbeit prüfen, kürzen und belegen", "Check, shorten and reference a paper", "academic-style", { words: "wissenschaft wissenschaftlich schreiben hausarbeit seminararbeit bachelorarbeit masterarbeit protokoll abgabe thesis academic writing paper" }),\n'],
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
