/**
 * What the converter brings along besides its packages, for the licence list of the website and of the app.
 * Update it together with engine/build.sh and the versions in package.json.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const read = (f) => readFileSync(join(here, f), "utf8").trim();

const WEBP = `Copyright (c) 2010, Google Inc. All rights reserved.

Redistribution and use in source and binary forms, with or without modification, are permitted provided that the following conditions are met:

  * Redistributions of source code must retain the above copyright notice, this list of conditions and the following disclaimer.

  * Redistributions in binary form must reproduce the above copyright notice, this list of conditions and the following disclaimer in the documentation and/or other materials provided with the distribution.

  * Neither the name of Google nor the names of its contributors may be used to endorse or promote products derived from this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.`;

/** Parts that are no package: [name, licence, text] */
export const PARTS = [
  ["FFmpeg 8.0, readers and decoders only", "LGPL-2.1-or-later", `This software uses libraries from the FFmpeg project under the LGPLv2.1. They are unmodified, contain no GPL parts and no encoders, and are compiled to WebAssembly in a file of their own (open-old.wasm), which can be replaced.\nWebsite: https://ffmpeg.org/\nSource code: https://codeload.github.com/FFmpeg/FFmpeg/tar.gz/refs/tags/n8.0\nThe steps to build the file, also with a changed FFmpeg, are in build.sh and shim.c in the folder apps/convert/engine of the source code of plumari.\n\n${read("engine/COPYING.LGPLv2.1")}`],
  ["Liberation Sans 2.1.5 (font)", "OFL-1.1", read("fonts/LICENSE")],
];

/** Compiled libraries inside packages: package name → text to put before its own licence. */
export const INSIDE = {
  "libheif-js": `This package contains libheif and libde265, unmodified, compiled to WebAssembly. Both are licensed under the LGPL, version 3 or later.\nSource code: https://github.com/strukturag/libheif and https://github.com/strukturag/libde265\nSource code of the package and steps to build it with changed libraries: https://github.com/catdad-experiments/libheif-js and https://github.com/catdad-experiments/libheif-emscripten\n\nThe LGPL below adds permissions to the GPL, version 3, which follows first.\n\n${read("engine/COPYING.GPLv3")}`,
  "@jsquash/webp": `This package contains libwebp, compiled to WebAssembly.\nSource code: https://chromium.googlesource.com/webm/libwebp\n\n${WEBP}\n\nLicence of the package:`,
  "@mediabunny/aac-encoder": "This package contains the AAC encoder of FFmpeg, unmodified, compiled to WebAssembly. FFmpeg is licensed under the LGPL.\nWebsite: https://ffmpeg.org/\nSource code of the package and steps to build it with a changed FFmpeg: https://github.com/Vanilagy/mediabunny/tree/main/packages/aac-encoder",
  "@mediabunny/flac-encoder": "This package contains libFLAC, compiled to WebAssembly.\nSource code: https://github.com/xiph/flac",
};
