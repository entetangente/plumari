/**
 * Packs the Store version of plumari as an MSIX. Runs after scripts/build-store.sh.
 *
 * node scripts/store/pack.mjs <folder with plumari.exe> <folder of the unpacked llama.cpp> <out.msix>
 *
 * SDK  folder with mrmsupport.dll (NuGet: Microsoft.Windows.SDK.BuildTools 10.0.22621.756; newer ones do
 *      not run under Wine 9) and index.exe made from index.c:
 *      x86_64-w64-mingw32-gcc -municode -O2 -o index.exe index.c -lole32 -luuid -lmsxml6
 * WIN  what starts Windows programs, "wine" on Linux and nothing on Windows
 * STORE_NAME, STORE_PUBLISHER, STORE_PUBLISHER_TITLE  from Partner Center, "Product identity".
 *      Without them it becomes a test package, which the Store does not accept.
 * The Store signs the package. For a test on a computer of your own it has to be signed first.
 */
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { msix } from "./msix.mjs";

const [app, engine, out] = process.argv.slice(2).map((p) => resolve(p));
if (!out) throw new Error("usage: pack.mjs <app folder> <engine folder> <out.msix>");
const root = join(import.meta.dirname, "../..");
const { SDK, WIN, STORE_NAME = "plumari.StoreTest", STORE_PUBLISHER = "CN=plumari Test", STORE_PUBLISHER_TITLE = "plumari Test" } = process.env;
const test = !process.env.STORE_NAME;
const version = JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version;
// The Store does not take a 0 in front, so the package counts one ahead: 0.9.0 is 1.9.0.0, 1.0.0 will be 2.0.0.0.
const [major, ...rest] = version.split(".");
const packed = [Number(major) + 1, ...rest, 0].join(".");
const work = mkdtempSync(join(tmpdir(), "plumari-msix-"));
const dir = join(work, "package");
const assets = join(dir, "Assets");
mkdirSync(assets, { recursive: true });
mkdirSync(join(dir, "engine"));

// The program. WebView2Loader.dll is linked, the web view itself comes with Windows.
copyFileSync(join(app, "plumari.exe"), join(dir, "plumari.exe"));
copyFileSync(join(app, "WebView2Loader.dll"), join(dir, "WebView2Loader.dll"));
// The entry for the right mouse button in the Explorer.
copyFileSync(join(app, test ? "plumari-menu-test.dll" : "plumari-menu.dll"), join(dir, "plumari-menu.dll"));
// Of llama.cpp only the server and what it loads.
const parts = readdirSync(engine).filter((f) => /^(llama-server\.exe|llama-server-impl\.dll|llama-common\.dll|llama\.dll|mtmd\.dll|ggml(-base|-cpu-.*)?\.dll|libomp\.dll|LICENSE.*)$/.test(f));
for (const need of ["llama-server.exe", "llama.dll", "ggml-cpu-x64.dll", "libomp.dll"]) if (!parts.includes(need)) throw new Error(`${need} is missing`);
for (const f of parts) copyFileSync(join(engine, f), join(dir, "engine", f.startsWith("LICENSE") ? `${f}.txt` : f));

// Pictures: the bird on its light plate, without the empty rim that the Mac wants around it.
const svg = readFileSync(join(root, "src-tauri/icons/app-icon.svg"), "utf8").replace(/^<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "");
const draw = (file, w, h, share) => {
  const side = 824 / share;
  const [bw, bh] = w > h ? [(side * w) / h, side] : [side, (side * h) / w];
  const src = join(work, "a.svg");
  writeFileSync(src, `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${512 - bw / 2} ${512 - bh / 2} ${bw} ${bh}">${svg}</svg>`);
  execFileSync("rsvg-convert", ["-w", w, "-h", h, "-o", join(assets, file), src]);
};
for (const s of [100, 125, 150, 200, 400]) {
  const px = (n) => Math.round((n * s) / 100);
  draw(`Square150x150Logo.scale-${s}.png`, px(150), px(150), 0.5);
  draw(`Wide310x150Logo.scale-${s}.png`, px(310), px(150), 0.5);
  draw(`Square44x44Logo.scale-${s}.png`, px(44), px(44), 1);
  draw(`StoreLogo.scale-${s}.png`, px(50), px(50), 1);
}
for (const s of [16, 20, 24, 30, 32, 36, 40, 44, 48, 60, 64, 72, 80, 96, 256]) {
  draw(`Square44x44Logo.targetsize-${s}.png`, s, s, 1);
  // Unplated: Windows puts no coloured square behind it, neither in the dark nor in the light taskbar.
  for (const form of ["unplated", "lightunplated"]) copyFileSync(join(assets, `Square44x44Logo.targetsize-${s}.png`), join(assets, `Square44x44Logo.targetsize-${s}_altform-${form}.png`));
}

const xml = (s) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const words = { NAME: STORE_NAME, PUBLISHER: STORE_PUBLISHER, PUBLISHER_TITLE: STORE_PUBLISHER_TITLE, TITLE: test ? "plumari Store-Test" : "plumari", VERSION: packed, MENU: test ? "50ee1081-7eac-4b60-a45e-e905efa70cf0" : "01cff0fe-9f02-42ac-acc9-748f53230b79" };
// The same file types as in the installer from GitHub.
const types = [...readFileSync(join(root, "src-tauri/installer.nsh"), "utf8").matchAll(/insertmacro PLUMARI_OPENS (\w+)/g)].map((m) => `<uap:FileType>.${m[1]}</uap:FileType>`);
writeFileSync(join(dir, "AppxManifest.xml"), readFileSync(join(import.meta.dirname, "AppxManifest.xml"), "utf8").replace(/<!--[\s\S]*?-->\s*/g, "").replace("@TYPES@", types.join("")).replace(/@(\w+)@/g, (_, k) => xml(words[k])));

const win = (p) => (WIN ? `Z:${p.replaceAll("/", "\\")}` : p);
const run = (tool, ...args) => {
  const all = [...(WIN ? [WIN] : []), join(SDK, tool), ...args];
  try {
    return execFileSync(all[0], all.slice(1), { cwd: work, encoding: "utf8", maxBuffer: 1 << 26 });
  } catch (e) {
    throw new Error(`${tool}: ${e.stdout}${e.stderr}`.replaceAll("\0", ""));
  }
};
// The index that finds the right size of a picture.
writeFileSync(join(work, "list.txt"), readdirSync(assets).map((f) => {
  const [name, qualifiers] = f.split(".");
  return `Assets\\${f}|ms-resource:///Files/Assets/${name}.png|${qualifiers.replace("altform", "alternateform")}\n`;
}).join(""));
run("index.exe", STORE_NAME, win(dir), win(join(work, "list.txt")));
const data = msix(dir);
writeFileSync(out, data);
console.log(`${out}: ${(data.length / 1e6).toFixed(1)} MB, ${packed}${test ? ", test package" : ""}`);
rmSync(work, { recursive: true });
