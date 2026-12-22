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
patch("export type Result =", "const LINKS = false as boolean;\nexport type Result =");
patch('...(share ? [{ id: "share"', '...(LINKS && share ? [{ id: "share"');
patch('...(shareSettings ? [{ id: "share-settings"', '...(LINKS && shareSettings ? [{ id: "share-settings"');
patch("{share && !shareSettings && <IconBtn", "{LINKS && share && !shareSettings && <IconBtn");
patch("{shareSettings && (\n            <DropdownMenu.Root", "{LINKS && shareSettings && (\n            <DropdownMenu.Root");
writeFileSync(frame, code);

// Files inside documents get their own store, see src/files-store.ts.
const db = join(to, "platform/idb.ts");
code = readFileSync(db, "utf8");
patch('const DB_NAME = "plumari";', 'import { emptyFiles, pack, sweep, unpack } from "~/files-store";\n\nconst DB_NAME = "plumari";');
patch("return wrap((await store(name)).get(key)) as Promise<T | undefined>;", "return unpack(await (wrap((await store(name)).get(key)) as Promise<T | undefined>));");
patch("return wrap((await store(name)).getAll()) as Promise<T[]>;", "return unpack(await (wrap((await store(name)).getAll()) as Promise<T[]>));");
patch("return wrap((await store(name)).index(index).getAll(value)) as Promise<T[]>;", "return unpack(await (wrap((await store(name)).index(index).getAll(value)) as Promise<T[]>));");
patch('return wrap((await store(name, "readwrite")).put(value, key));', 'const packed = await pack(value);\n    return wrap((await store(name, "readwrite")).put(packed, key));');
patch('return wrap((await store(name, "readwrite")).clear());', `await wrap((await store(name, "readwrite")).clear());
    if (!(await Promise.all((["docs", "tray", "kv"] as const).map(async (n) => wrap((await store(n)).count())))).some(Boolean)) await emptyFiles();`);
code += `
/** At the start: removes files of documents that are gone. */
export async function tidyFiles() {
  await sweep(await Promise.all((["docs", "tray", "kv"] as const).map(async (n) => wrap((await store(n)).getAll()))));
}
`;
writeFileSync(db, code);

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
];
for (const f of walk(to).filter((f) => /\.(ts|tsx)$/.test(f))) {
  const old = readFileSync(f, "utf8");
  const neu = WORDS.reduce((t, [a, b]) => t.replaceAll(a, b), old);
  if (neu !== old) writeFileSync(f, neu);
}
console.log(`Copied ${walk(to).length} files.`);
