/**
 * Writes public/licenses.txt: the licence texts of everything inside the app (npm packages, fonts
 * and Rust crates), after the licence of plumari itself. MIT, ISC, BSD, Apache, MPL and the Open Font License ask for that.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { INSIDE, PARTS } from "../web/apps/convert/licences.mjs";

const root = join(import.meta.dirname, "..");
const line = "=".repeat(80);
const texts = (dir) => {
  const out = [];
  for (const f of readdirSync(dir)) if (/^(licen[cs]e|copying|notice|unlicense)/i.test(f) && statSync(join(dir, f)).isFile()) out.push(readFileSync(join(dir, f), "utf8").trim());
  for (const inner of ["licenses", "LICENSES"].filter((d) => readdirSync(dir).includes(d)))
    for (const e of readdirSync(join(dir, inner), { recursive: true })) if (statSync(join(dir, inner, e)).isFile()) out.push(readFileSync(join(dir, inner, e), "utf8").trim());
  return out.join("\n\n");
};
const none = (license, author) => `${license} licence${author ? `, ${author}` : ""}. The package contains no separate licence file.`;

const npm = new Map();
function find(name, from) {
  for (let dir = from; ; dir = dirname(dir)) {
    const p = join(dir, "node_modules", name);
    if (existsSync(join(p, "package.json"))) return realpathSync(p);
    if (dirname(dir) === dir) return null;
  }
}
function walk(name, from) {
  // speech-rule-engine and mj-context-menu belong to MathJax but are not part of the app.
  if (name.startsWith("@types/") || name === "speech-rule-engine" || name === "mj-context-menu") return;
  const dir = find(name, from);
  if (!dir) return;
  const pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
  const key = `${pkg.name} ${pkg.version}`;
  if (npm.has(key)) return;
  const author = typeof pkg.author === "string" ? pkg.author : pkg.author?.name;
  npm.set(key, { license: pkg.license ?? "see text", text: texts(dir) || none(pkg.license, author) });
  for (const dep of Object.keys(pkg.dependencies ?? {})) walk(dep, dir);
}
for (const name of Object.keys(JSON.parse(readFileSync(join(root, "package.json"), "utf8")).dependencies)) walk(name, root);
const mp3 = [...npm].find(([k]) => k.startsWith("@mediabunny/mp3-encoder "));
if (mp3)
  mp3[1].text = `This package contains the LAME MP3 encoder 3.100, unmodified, compiled to WebAssembly. LAME is licensed under the LGPL.\nWebsite: https://lame.sourceforge.io/\nSource code: https://sourceforge.net/projects/lame/files/lame/3.100/\nSource code of the package and steps to build it with a changed LAME: https://github.com/Vanilagy/mediabunny/tree/main/packages/mp3-encoder\n\n${mp3[1].text}`;

for (const [name, text] of Object.entries(INSIDE)) {
  const p = [...npm].find(([k]) => k.startsWith(`${name} `));
  if (!p) throw new Error(`licences.mjs names ${name}, which is not installed`);
  p[1].text = `${text}\n\n${p[1].text}`;
}

const own = join(homedir(), ".cargo/bin/cargo");
// All systems, so every version shows the same, complete list.
const platforms = ["aarch64-apple-darwin", "x86_64-pc-windows-gnu", "x86_64-unknown-linux-gnu"].flatMap((p) => ["--filter-platform", p]);
const args = ["metadata", "--format-version", "1", "--locked", ...platforms, "--manifest-path", join(root, "src-tauri/Cargo.toml")];
const meta = JSON.parse(execFileSync(existsSync(own) ? own : "cargo", args, { maxBuffer: 1 << 28, env: { ...process.env, PATH: `${dirname(own)}:${process.env.PATH}` } }));
// Only what is linked into the app: normal dependencies, not build scripts or tests.
const nodes = new Map(meta.resolve.nodes.map((n) => [n.id, n]));
const used = new Set();
(function follow(id) {
  if (used.has(id)) return;
  used.add(id);
  for (const d of nodes.get(id).deps) if (d.dep_kinds.some((k) => k.kind === null)) follow(d.pkg);
})(meta.resolve.root);
const crates = meta.packages
  .filter((p) => used.has(p.id) && p.id !== meta.resolve.root)
  .map((p) => [`${p.name} ${p.version}`, { license: p.license ?? "see text", text: texts(dirname(p.manifest_path)) || none(p.license, p.repository) }]);

// Stops the build when an update brings a licence nobody has looked at, such as the GPL.
// LGPL and MPL parts are allowed because they are named with their source in THIRD_PARTY_NOTICES.md.
const FINE = /^(MIT(-0)?|Apache-2\.0( WITH LLVM-exception)?|BSD-[23]-Clause|0BSD|ISC|Zlib|Unlicense|CC0-1\.0|BSL-1\.0|Unicode-3\.0|OFL-1\.1|MPL-2\.0|LGPL-3\.0)$/;
const fine = (license) => String(license).replace(/[()]/g, "").split(" AND ").every((part) => part.split(/ OR |\s*\/\s*/).some((one) => FINE.test(one.trim())));
const odd = [...npm, ...crates].filter(([k, v]) => !fine(v.license) && !k.startsWith("plumari-tray "));
if (odd.length) throw new Error(`Check these licences first, then add them in licenses.mjs: ${odd.map(([k, v]) => `${k} (${v.license})`).join(", ")}`);

const font = (name, pkg) => [`${name} (font)`, { license: "OFL-1.1", text: texts(join(root, "node_modules", pkg)) }];
const fonts = [font("Geist", "@fontsource-variable/geist"), font("JetBrains Mono", "@fontsource-variable/jetbrains-mono")];
for (const [n, f] of fonts) if (!f.text) throw new Error(`No licence text for ${n}`);

// Parts that come from neither npm nor Cargo, most of them only in the Windows version. The file name is the heading.
const extra = readdirSync(join(root, "scripts/licences")).filter((f) => f.endsWith(".txt")).sort().map((f) => {
  const [, name, license] = f.match(/^(.*) \((.*)\)\.txt$/);
  return [name, { license, text: readFileSync(join(root, "scripts/licences", f), "utf8").trim() }];
});

extra.push(...PARTS.map(([name, license, text]) => [name, { license, text }]));

const by = ([a], [b]) => a.localeCompare(b);
const all = [...fonts, ...[...npm].filter(([k]) => !k.startsWith("@fontsource")).sort(by), ...crates.sort(by), ...extra];
const own_licence = ["NOTICE", "LICENSE"].map((f) => readFileSync(join(root, f), "utf8").trim()).join("\n\n");
mkdirSync(join(root, "public"), { recursive: true });
writeFileSync(join(root, "public/licenses.txt"), `${line}\nplumari (AGPL-3.0-only)\n${line}\n\n${own_licence}\n\n${line}\n\nplumari uses the following free software and fonts. Each keeps its own licence. Thank you to everyone who made them.\n\n${all.map(([k, v]) => `${line}\n${k} (${v.license})\n${line}\n\n${v.text}\n`).join("\n")}`);
console.log(`licenses.txt: ${npm.size} npm packages, ${crates.length} crates, ${fonts.length} fonts, ${extra.length} other parts`);
