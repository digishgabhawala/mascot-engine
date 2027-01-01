import { inflateSync } from 'node:zlib';
import type { Dots } from '../src/assets/model.ts';

/** Dots along a side. A chart of colours has a few hundred. */
const LARGEST = 4096;
/** Numbers for each dot, by the kind of picture: grey, red green blue, a number of the palette, grey and clear, all four. */
const WIDE: Record<number, number> = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };

/** Reads a PNG picture, of any kind but interlaced. Node has no reader of its own, and a model needs only its chart of colours. */
export function readPng(bytes: Uint8Array): Dots {
  const b = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength), wrong = (why: string): never => { throw new Error(`The picture with the colours cannot be read: ${why}`); };
  if (b.length < 45 || b.toString('latin1', 0, 8) !== '\x89PNG\r\n\x1a\n') wrong('it is no PNG file; save it as one, next to the model');
  const width = b.readUInt32BE(16), height = b.readUInt32BE(20), depth = b[24]!, kind = b[25]!, wide = WIDE[kind] ?? wrong('it is of an unknown kind');
  if (!width || !height || width > LARGEST || height > LARGEST) wrong(`it is ${width} x ${height} dots, and may be at most ${LARGEST} x ${LARGEST}`);
  if (![1, 2, 4, 8, 16].includes(depth) || b[28]) wrong('it is interlaced; save it again without that');
  let palette = b.subarray(0, 0);
  const packed: Buffer[] = [];
  for (let at = 8; at + 12 <= b.length;) {
    const long = b.readUInt32BE(at), name = b.toString('latin1', at + 4, at + 8), data = b.subarray(at + 8, at + 8 + long);
    if (data.length < long) wrong('it is cut off');
    if (name === 'PLTE') palette = data; else if (name === 'IDAT') packed.push(data); else if (name === 'IEND') break;
    at += long + 12;
  }
  const row = Math.ceil((width * wide * depth) / 8), back = Math.max(1, (wide * depth) >> 3), all = (row + 1) * height;
  let raw: Buffer;
  try { raw = inflateSync(Buffer.concat(packed), { maxOutputLength: all }); } catch { return wrong('it is broken'); }
  if (raw.length < all) wrong('it is cut off');
  // Each row says how it was written: as it is, or as the difference to the left, above, both, or the closest of three.
  const lines = new Uint8Array(row * height);
  for (let y = 0; y < height; y++) {
    const how = raw[y * (row + 1)]!;
    for (let x = 0; x < row; x++) {
      const i = y * row + x, a = x >= back ? lines[i - back]! : 0, up = y ? lines[i - row]! : 0, c = y && x >= back ? lines[i - row - back]! : 0, p = a + up - c, [pa, pb, pc] = [Math.abs(p - a), Math.abs(p - up), Math.abs(p - c)];
      lines[i] = raw[y * (row + 1) + 1 + x]! + (how === 1 ? a : how === 2 ? up : how === 3 ? (a + up) >> 1 : how === 4 ? (pa <= pb && pa <= pc ? a : pb <= pc ? up : c) : 0);
    }
  }
  /** One number of a dot, 0 to 255, or its place in the palette. */
  const number = (x: number, y: number, k: number): number => {
    const n = x * wide + k;
    if (depth >= 8) return lines[y * row + n * (depth / 8)]!;
    const v = (lines[y * row + ((n * depth) >> 3)]! >> (8 - depth - ((n * depth) % 8))) & ((1 << depth) - 1);
    return kind === 3 ? v : (v * 255) / ((1 << depth) - 1);
  };
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const first = number(x, y, 0), rgb = kind === 3 ? [0, 1, 2].map((k) => palette[first * 3 + k] ?? 0) : wide < 3 ? [first, first, first] : [first, number(x, y, 1), number(x, y, 2)];
    data.set([...rgb, 255], (y * width + x) * 4);
  }
  return { width, height, data };
}
