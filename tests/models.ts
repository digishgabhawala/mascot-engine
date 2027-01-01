import { deflateSync } from 'node:zlib';

// Small model files and pictures for the tests of `asset import`, made here so that each can be broken in its own way.
type Json = Record<string, unknown>;
export type Triangle = readonly [number[], number[], number[]];

/** A binary glTF file around its two parts. */
export function pack(json: unknown, bin: Uint8Array = new Uint8Array()): Uint8Array {
  const text = Buffer.from(typeof json === 'string' ? json : JSON.stringify(json)), words = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 32)]), head = Buffer.alloc(20), more = Buffer.alloc(8);
  [0x46546c67, 2, 28 + words.length + bin.length, words.length, 0x4e4f534a].forEach((v, i) => head.writeUInt32LE(v, i * 4));
  more.writeUInt32LE(bin.length, 0);
  more.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([head, words, more, bin]);
}

/** One shape of plain triangles. `at`: a place in the chart for each triangle. `more` replaces parts of the file in words. */
export function glb(triangles: readonly Triangle[], { at, more = {} }: { at?: readonly (readonly [number, number])[]; more?: Json } = {}): Uint8Array {
  const spots = new Float32Array(triangles.flat(2)), chart = new Float32Array((at ?? []).flatMap((p) => [...p, ...p, ...p])), count = triangles.length * 3;
  return pack({
    asset: { version: '2.0' }, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, ...(at ? { TEXCOORD_0: 1 } : {}) }, material: 0 }] }],
    materials: [{ pbrMetallicRoughness: at ? { baseColorTexture: { index: 0 } } : { baseColorFactor: [1, 0, 0, 1] } }], textures: [{ source: 0 }], images: [{ uri: 'chart.png' }],
    accessors: [{ bufferView: 0, componentType: 5126, count, type: 'VEC3' }, { bufferView: 1, componentType: 5126, count, type: 'VEC2' }],
    bufferViews: [{ buffer: 0, byteLength: spots.byteLength }, { buffer: 0, byteOffset: spots.byteLength, byteLength: chart.byteLength }],
    ...more,
  }, Buffer.concat([Buffer.from(spots.buffer), Buffer.from(chart.buffer)]));
}

/** A cube with its corners at 0 and 1, seen from outside against the clock. */
export const cube: Triangle[] = [[0, 1, 2], [1, 2, 0], [2, 0, 1]].flatMap(([a, b, c]) => [0, 1].flatMap((side) => {
  const corner = (u: number, v: number): number[] => { const p = [0, 0, 0]; p[a!] = side; p[b!] = u; p[c!] = v; return p; }, [p, q, r, s] = [corner(0, 0), corner(1, 0), corner(1, 1), corner(0, 1)];
  return (side ? [[p, q, r], [p, r, s]] : [[p, r, q], [p, s, r]]) as Triangle[];
}));
/** A standing tube with this many flat sides, open at both ends. */
export const drum = (sides: number): Triangle[] => Array.from({ length: sides }, (_, i): Triangle[] => {
  const on = (k: number, y: number): number[] => [Math.cos((k * 2 * Math.PI) / sides), y, -Math.sin((k * 2 * Math.PI) / sides)];
  return [[on(i, 0), on(i + 1, 0), on(i + 1, 2)], [on(i, 0), on(i + 1, 2), on(i, 2)]];
}).flat();

const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const chunk = (name: string, data: Uint8Array): Buffer => {
  const body = Buffer.concat([Buffer.from(name, 'latin1'), data]), out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE((body.reduce((c, b) => CRC[(c ^ b) & 255]! ^ (c >>> 8), 0xffffffff) ^ 0xffffffff) >>> 0, body.length + 4);
  return out;
};
/** A PNG file from its rows as they are packed, each with the number of its filter in front. */
export function png(width: number, height: number, rows: Uint8Array, { depth = 8, kind = 2, palette, woven = 0 }: { depth?: number; kind?: number; palette?: number[]; woven?: number } = {}): Uint8Array {
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0);
  head.writeUInt32BE(height, 4);
  head.set([depth, kind, 0, 0, woven], 8);
  return Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), chunk('IHDR', head), ...(palette ? [chunk('PLTE', Uint8Array.from(palette))] : []), chunk('IDAT', deflateSync(rows)), chunk('IEND', new Uint8Array())]);
}
