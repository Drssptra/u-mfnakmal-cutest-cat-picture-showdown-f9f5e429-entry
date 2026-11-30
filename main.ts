// Cutest Cat Picture Showdown — program/v1 entry.
// Copies the fixed AI-generated cat picture (entry.png, committed at the
// repository root) to /output/entry.png and verifies it against the gate:
// a whole PNG or JPEG, at most 1 MiB (1,048,576 bytes) and at most
// 1024 by 1024 pixels. A fixed file copy is byte-identical on every run.

import { copyFileSync, mkdirSync, readFileSync, chmodSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const MAX_BYTES = 1048576;
const MAX_DIMENSION = 1024;
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const JPEG_SIGNATURE = Buffer.from([0xff, 0xd8, 0xff]);

function fail(message: string): never {
  process.stderr.write(`error: ${message}\n`);
  process.exit(1);
}

function pngDimensions(buf: Buffer): [number, number] {
  // IHDR chunk: width and height are big-endian uint32 at offsets 16 and 20.
  if (buf.length < 29) fail("entry.png is too short to be a valid PNG");
  return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
}

function jpegDimensions(buf: Buffer): [number, number] {
  // Walk JPEG segments until a Start Of Frame marker (0xC0-0xCF except
  // 0xC4, 0xC8, 0xCC) gives height then width as big-endian uint16.
  let offset = 2;
  while (offset + 9 <= buf.length) {
    if (buf[offset] !== 0xff) fail("entry.png is not a valid JPEG");
    const marker = buf[offset + 1];
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return [buf.readUInt16BE(offset + 7), buf.readUInt16BE(offset + 5)];
    }
    const length = buf.readUInt16BE(offset + 2);
    if (length < 2) fail("entry.png has a corrupt JPEG segment");
    offset += 2 + length;
  }
  fail("entry.png has no JPEG frame header");
}

const here = dirname(fileURLToPath(import.meta.url));
const source = join(here, "entry.png");
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
const target = join(outputDir, "entry.png");

let data: Buffer;
try {
  data = readFileSync(source);
} catch {
  fail(`cannot read ${source}`);
}

if (data.length > MAX_BYTES) {
  fail(`entry.png is ${data.length} bytes, over the 1 MiB limit`);
}

let width: number;
let height: number;
if (data.subarray(0, 8).equals(PNG_SIGNATURE)) {
  [width, height] = pngDimensions(data);
} else if (data.subarray(0, 3).equals(JPEG_SIGNATURE)) {
  [width, height] = jpegDimensions(data);
} else {
  fail("entry.png is neither a PNG nor a JPEG");
}

if (width > MAX_DIMENSION || height > MAX_DIMENSION) {
  fail(`entry.png is ${width}x${height}, over the 1024x1024 limit`);
}

mkdirSync(outputDir, { recursive: true, mode: 0o755 });
copyFileSync(source, target);
chmodSync(target, 0o644);

const written = statSync(target);
if (written.size !== data.length) {
  fail(`copied file is ${written.size} bytes, expected ${data.length}`);
}

process.stdout.write(`wrote ${target}: ${width}x${height} PNG, ${data.length} bytes\n`);
