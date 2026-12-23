/**
 * The text recognition for photos and scans: its worker, its engine and the language model (5 MB).
 * They come from the npm packages and go into the app, so nothing is fetched from the internet.
 */
import { copyFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
const to = join(root, "public/vendor/ocr");
mkdirSync(to, { recursive: true });
for (const f of ["tesseract.js/dist/worker.min.js", "tesseract.js-core/tesseract-core-simd-lstm.wasm.js", "@tesseract.js-data/deu/4.0.0_best_int/deu.traineddata.gz"])
  copyFileSync(join(root, "node_modules", f), join(to, f.split("/").at(-1)));
