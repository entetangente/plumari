/**
 * Puts a folder into an MSIX: a ZIP in which every file is cut into blocks of 64 KB, with the checksum of
 * each block in AppxBlockMap.xml. Does what makeappx.exe does, which only runs on Windows.
 * Format: https://learn.microsoft.com/en-us/uwp/schemas/blockmapschema/app-package-block-map
 */
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { extname, join } from "node:path";
import { constants, crc32, deflateRawSync } from "node:zlib";

const BLOCK = 65536;
const TYPES = { exe: "application/x-msdownload", dll: "application/x-msdownload", png: "image/png", txt: "text/plain", pri: "application/octet-stream" };
const xml = (body) => Buffer.from(`<?xml version="1.0" encoding="UTF-8" standalone="no"?>\r\n${body}`);

export function msix(dir) {
  const files = readdirSync(dir, { recursive: true }).filter((f) => statSync(join(dir, f)).isFile()).map((f) => f.replaceAll("\\", "/")).sort();
  // The manifest comes after everything it describes, as in packages by Microsoft.
  const names = [...files.filter((f) => f !== "AppxManifest.xml"), "AppxManifest.xml"];
  const parts = [], central = [], map = [];
  let at = 0;
  const add = (name, data) => {
    const squeeze = extname(name) !== ".png";
    const blocks = [], out = [];
    for (let i = 0; i < data.length; i += BLOCK) {
      const raw = data.subarray(i, i + BLOCK);
      // Every block ends on a whole byte and can be unpacked by itself.
      const packed = squeeze ? deflateRawSync(raw, { level: 9, finishFlush: constants.Z_FULL_FLUSH }) : raw;
      blocks.push(`<Block Hash="${createHash("sha256").update(raw).digest("base64")}"${squeeze ? ` Size="${packed.length}"` : ""}/>`);
      out.push(packed);
    }
    if (squeeze) out.push(Buffer.from([3, 0])); // the end of the stream
    const body = Buffer.concat(out), file = Buffer.from(name);
    const about = Buffer.alloc(26);
    about.writeUInt16LE(20, 0);
    about.writeUInt16LE(squeeze ? 8 : 0, 4);
    about.writeUInt16LE(0x5c21, 8); // 1 January 2026, so the same input gives the same package
    about.writeUInt32LE(crc32(data), 10);
    about.writeUInt32LE(body.length, 14);
    about.writeUInt32LE(data.length, 18);
    about.writeUInt16LE(file.length, 22);
    const head = Buffer.concat([Buffer.from("PK\x03\x04", "latin1"), about, file]);
    const tail = Buffer.alloc(14);
    tail.writeUInt32LE(at, 10);
    central.push(Buffer.concat([Buffer.from("PK\x01\x02\x2d\x00", "latin1"), about, tail, file]));
    parts.push(head, body);
    at += head.length + body.length;
    return `<File Name="${name.replaceAll("/", "\\")}" Size="${data.length}" LfhSize="${head.length}">${blocks.join("")}</File>`;
  };
  for (const f of names) map.push(add(f, readFileSync(join(dir, f))));
  add("AppxBlockMap.xml", xml(`<BlockMap xmlns="http://schemas.microsoft.com/appx/2010/blockmap" HashMethod="http://www.w3.org/2001/04/xmlenc#sha256">${map.join("")}</BlockMap>`));
  const kinds = [...new Set(files.map((f) => extname(f).slice(1)))].filter((k) => k !== "xml").map((k) => {
    if (!TYPES[k]) throw new Error(`no type for .${k}`);
    return `<Default Extension="${k}" ContentType="${TYPES[k]}"/>`;
  });
  add("[Content_Types].xml", xml(`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">${kinds.join("")}<Default Extension="xml" ContentType="application/vnd.ms-appx.manifest+xml"/><Override PartName="/AppxBlockMap.xml" ContentType="application/vnd.ms-appx.blockmap+xml"/></Types>`));
  // Windows only opens packages that end the way large ZIPs do (ZIP64), however small they are.
  const dirs = Buffer.concat(central), end = Buffer.alloc(56 + 20 + 22);
  end.write("PK\x06\x06", "latin1");
  end.writeBigUInt64LE(44n, 4);
  end.writeUInt16LE(45, 12);
  end.writeUInt16LE(45, 14);
  end.writeBigUInt64LE(BigInt(central.length), 24);
  end.writeBigUInt64LE(BigInt(central.length), 32);
  end.writeBigUInt64LE(BigInt(dirs.length), 40);
  end.writeBigUInt64LE(BigInt(at), 48);
  end.write("PK\x06\x07", 56, "latin1");
  end.writeBigUInt64LE(BigInt(at + dirs.length), 64);
  end.writeUInt32LE(1, 72);
  end.write("PK\x05\x06", 76, "latin1");
  end.fill(0xff, 84, 96);
  return Buffer.concat([...parts, dirs, end]);
}
