import * as THREE from 'three';
import { z } from 'zod';

// Reads a free 3D model, a binary glTF file (.glb), as faces with a colour each. The file comes from outside:
// every number in it is checked before it is used, and what it cannot be is said in a plain message.

/** Colours of a picture, four bytes for each dot. */
export interface Dots { width: number; height: number; data: Uint8Array }
/** `colour` is #rrggbb; `column` is the same for all faces that took theirs from one column of a colour chart. `of`: the body it belongs to. */
export interface Face { corners: [THREE.Vector3, THREE.Vector3, THREE.Vector3]; colour: string; column: string; of: number }

/** Faces a file may have, far more than are drawn in the end; numbers that are read for them; and parts, each counted as often as it is used. */
const MOST = 60_000, NUMBERS = MOST * 40, PARTS = 10_000;
const index = z.int().min(0).max(1e6), three = z.tuple([z.number(), z.number(), z.number()]), four = z.tuple([z.number(), z.number(), z.number(), z.number()]);
const texture = z.object({ index, texCoord: index.default(0), extensions: z.object({ KHR_texture_transform: z.object({ offset: z.tuple([z.number(), z.number()]).default([0, 0]), scale: z.tuple([z.number(), z.number()]).default([1, 1]), rotation: z.number().default(0), texCoord: index.optional() }).optional() }).optional() });
/** What is read of the part in words; the rest, such as animations, does not matter here. */
const gltf = z.object({
  scene: index.default(0), scenes: z.array(z.object({ nodes: z.array(index).default([]) })).min(1),
  nodes: z.array(z.object({ mesh: index.optional(), children: z.array(index).default([]), matrix: z.array(z.number()).length(16).optional(), translation: three.default([0, 0, 0]), rotation: four.default([0, 0, 0, 1]), scale: three.default([1, 1, 1]) })),
  meshes: z.array(z.object({ primitives: z.array(z.object({ mode: index.default(4), attributes: z.record(z.string(), index), indices: index.optional(), material: index.optional(), extensions: z.record(z.string(), z.unknown()).optional() })) })),
  materials: z.array(z.object({ pbrMetallicRoughness: z.object({ baseColorFactor: four.default([1, 1, 1, 1]), baseColorTexture: texture.optional() }).prefault({}) })).default([]),
  textures: z.array(z.object({ source: index.optional() })).default([]), images: z.array(z.object({ uri: z.string().max(1000).optional(), bufferView: index.optional() })).default([]),
  accessors: z.array(z.object({ bufferView: index.optional(), byteOffset: z.int().min(0).default(0), componentType: z.int(), normalized: z.boolean().default(false), count: z.int().min(0), type: z.string(), sparse: z.unknown().optional() })),
  bufferViews: z.array(z.object({ buffer: index, byteOffset: z.int().min(0).default(0), byteLength: z.int().min(0), byteStride: z.int().min(4).max(252).optional() })),
  extensionsRequired: z.array(z.string()).default([]),
});
const WIDE: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const READ: Record<number, readonly [bytes: number, full: number, read: (v: DataView, at: number) => number]> = {
  5120: [1, 127, (v, at) => v.getInt8(at)], 5121: [1, 255, (v, at) => v.getUint8(at)], 5122: [2, 32767, (v, at) => v.getInt16(at, true)],
  5123: [2, 65535, (v, at) => v.getUint16(at, true)], 5125: [4, 4294967295, (v, at) => v.getUint32(at, true)], 5126: [4, 1, (v, at) => v.getFloat32(at, true)],
};
/** Ways to pack a file that change nothing we read, or that are read here. */
const FINE = ['KHR_texture_transform', 'KHR_materials_unlit', 'KHR_mesh_quantization', 'KHR_materials_emissive_strength', 'KHR_materials_specular', 'KHR_materials_ior'];

const hex = (...rgb: number[]): string => `#${rgb.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`;
/** Colour numbers in the file count light; pictures and our palette count what one sees. */
const seen = (v: number): number => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.max(0, v) ** (1 / 2.4) - 0.055);

/** The faces of a model, in its own units. `picture` opens the picture with the colours: a file next to the model, or the bytes of one inside it. */
export function readModel(bytes: Uint8Array, picture: (from: string | Uint8Array) => Dots): Face[] {
  const wrong = (why: string): never => { throw new Error(`This model cannot be read: ${why}`); }, view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 20 || view.getUint32(0, true) !== 0x46546c67) wrong('it is no .glb file; export it as "glTF binary"');
  if (view.getUint32(4, true) !== 2) wrong('it is not glTF version 2');
  const long = view.getUint32(12, true);
  if (view.getUint32(16, true) !== 0x4e4f534a || long > bytes.length - 20) wrong('its first part is broken');
  let text: unknown;
  try { text = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + long))); } catch { wrong('its first part is broken'); }
  const { data, error } = gltf.safeParse(text);
  if (!data) return wrong(`${error.issues[0]!.path.join('.')}: ${error.issues[0]!.message}`);
  const odd = data.extensionsRequired.find((e) => !FINE.includes(e)), own = 20 + long + 8;
  if (odd) wrong(`it is packed with ${odd.slice(0, 60)}; export it without compression`);
  const shapes = own <= bytes.length && view.getUint32(own - 4, true) === 0x004e4942 ? bytes.subarray(own, own + Math.min(view.getUint32(own - 8, true), bytes.length - own)) : bytes.subarray(0, 0);
  const pick = <T>(list: readonly T[], i: number, what: string): T => list[i] ?? wrong(`it names a ${what} that is not there`);
  const piece = (i: number): { part: Uint8Array; stride: number | undefined } => {
    const { buffer, byteOffset, byteLength, byteStride } = pick(data.bufferViews, i, 'piece of data');
    if (buffer || byteOffset + byteLength > shapes.length) wrong('its shapes are in another file, or cut off; export it as one .glb file');
    return { part: shapes.subarray(byteOffset, byteOffset + byteLength), stride: byteStride };
  };
  let numbers = 0;
  /** Rows of numbers. */
  const rows = (i: number, wide: number): number[][] => {
    const { bufferView, byteOffset, componentType, normalized, count, type, sparse } = pick(data.accessors, i, 'list of numbers'), [size, full, read] = READ[componentType] ?? wrong('it has numbers of an unknown kind');
    if (bufferView === undefined || sparse !== undefined) return wrong('it leaves out numbers; export it without sparse accessors');
    const { part, stride = size * WIDE[type]! } = piece(bufferView), own = new DataView(part.buffer, part.byteOffset, part.byteLength);
    if (!(WIDE[type]! >= wide) || count > MOST * 3 || (count && byteOffset + (count - 1) * stride + size * WIDE[type]! > part.length)) wrong('a list of numbers does not fit');
    if ((numbers += count * wide) > NUMBERS) wrong(`it has more than ${MOST} faces, or uses the same ones again and again`);
    return Array.from({ length: count }, (_, k) => Array.from({ length: wide }, (_, j) => { const v = read(own, byteOffset + k * stride + j * size); return Number.isFinite(v) ? (normalized ? Math.max(-1, v / full) : v) : wrong('a number is not finite'); }));
  };
  const charts = new Map<number, Chart>();
  const chart = (i: number): Chart => {
    const source = pick(data.textures, i, 'picture').source ?? wrong('its picture is of an unknown kind'), { uri, bufferView } = pick(data.images, source, 'picture');
    if (!charts.has(source)) charts.set(source, new Chart(picture(uri ?? piece(bufferView ?? wrong('its picture is missing')).part)));
    return charts.get(source)!;
  };

  const out: Face[] = [], open: [node: number, from: THREE.Matrix4, deep: number][] = pick(data.scenes, data.scene, 'scene').nodes.map((n) => [n, new THREE.Matrix4(), 0]);
  let parts = open.length, body = 0;
  for (let next = open.pop(); next; next = open.pop()) {
    const [id, from, deep] = next, { mesh, children, matrix, translation, rotation, scale } = pick(data.nodes, id, 'part');
    if (deep > 100 || (parts += children.length) > PARTS) wrong('its parts hold each other without end, or are too many');
    const at = from.clone().multiply(matrix ? new THREE.Matrix4().fromArray(matrix) : new THREE.Matrix4().compose(new THREE.Vector3(...translation), new THREE.Quaternion(...rotation).normalize(), new THREE.Vector3(...scale)));
    for (const c of children) open.push([c, at, deep + 1]);
    if (mesh === undefined) continue;
    const inside = at.determinant() < 0;
    for (const { mode, attributes, indices, material, extensions = {} } of pick(data.meshes, mesh, 'shape').primitives) {
      if (mode < 4) continue; // points and lines
      if (mode > 4) wrong('its faces are strips; export it with plain triangles');
      if (Object.keys(extensions).some((e) => /compress/i.test(e))) wrong('it is compressed; export it without compression');
      body++;
      const spots = rows(attributes.POSITION ?? wrong('a shape has no points'), 3).map((p) => new THREE.Vector3(...(p as [number, number, number])).applyMatrix4(at)), list = indices === undefined ? spots.map((_, i) => i) : rows(indices, 1).map(([i]) => i!);
      if (list.length % 3 || list.some((i) => i >= spots.length)) wrong('a face names a point that is not there');
      if (out.length + list.length / 3 > MOST) wrong(`it has more than ${MOST} faces`);
      const { baseColorFactor: [r, g, b], baseColorTexture: map } = (material === undefined ? undefined : pick(data.materials, material, 'material'))?.pbrMetallicRoughness ?? { baseColorFactor: [0.8, 0.8, 0.8, 1] as const };
      const turned = new THREE.Matrix3().getNormalMatrix(at), ways = attributes.NORMAL === undefined ? undefined : rows(attributes.NORMAL, 3), ahead = new THREE.Vector3(), side = new THREE.Vector3();
      const painted = attributes.COLOR_0 === undefined ? undefined : rows(attributes.COLOR_0, 3), { offset, scale: size, rotation: turn, texCoord } = { offset: [0, 0] as const, scale: [1, 1] as const, rotation: 0, texCoord: undefined, ...map?.extensions?.KHR_texture_transform };
      const spotsOnMap = map && rows(attributes[`TEXCOORD_${texCoord ?? map.texCoord}`] ?? wrong('a shape does not say where its colours are'), 2);
      for (let k = 0; k < list.length; k += 3) {
        const three: [number, number, number] = [list[k]!, list[k + (inside ? 2 : 1)]!, list[k + (inside ? 1 : 2)]!], mean = (of: number[][], j: number): number => three.reduce((n, i) => n + of[i]![j]!, 0) / 3;
        // Some files list the corners the wrong way round and only their normals say what is outside.
        if (ways) {
          const [a, c, d] = three.map((i) => spots[i]!) as [THREE.Vector3, THREE.Vector3, THREE.Vector3];
          if (ahead.set(mean(ways, 0), mean(ways, 1), mean(ways, 2)).applyMatrix3(turned).dot(c.clone().sub(a).cross(side.subVectors(d, a))) < 0) three.reverse();
        }
        let light = [r, g, b].map((v, j) => seen(v * (painted ? mean(painted, j) : 1))), column = hex(...light);
        if (map && spotsOnMap) {
          const u = mean(spotsOnMap, 0) * size[0], v = mean(spotsOnMap, 1) * size[1], on = chart(map.index).at(offset[0] + u * Math.cos(turn) + v * Math.sin(turn), offset[1] + v * Math.cos(turn) - u * Math.sin(turn));
          light = light.map((c, j) => (c * on.rgb[j]!) / 255);
          column += ` ${map.index} ${on.column}`;
        }
        out.push({ corners: three.map((i) => spots[i]!) as Face['corners'], colour: hex(...light), column, of: body });
      }
    }
  }
  if (!out.length) wrong('there are no faces in it');
  return out;
}

/** How much two neighbours in a chart may differ, all three colours together, and still be one column: a change from light to dark, in the rough steps of a small palette. */
const SLOW = 40;
/** A picture with a row of plain or slowly changing colours, to which free models point instead of having colours of their own. */
class Chart {
  private readonly dots: Dots;
  private readonly found: { left: number; right: number; top: number; low: number }[] = [];
  constructor(dots: Dots) { this.dots = dots; }

  private same(x: number, y: number, x2: number, y2: number): boolean {
    const { data, width, height } = this.dots;
    if (x2 < 0 || y2 < 0 || x2 >= width || y2 >= height) return false;
    const i = (y * width + x) * 4, j = (y2 * width + x2) * 4;
    return Math.abs(data[i]! - data[j]!) + Math.abs(data[i + 1]! - data[j + 1]!) + Math.abs(data[i + 2]! - data[j + 2]!) <= SLOW;
  }

  /** The colour at a place, 0 to 1 across and down, and the name of its column. */
  at(u: number, v: number): { rgb: number[]; column: string } {
    const { data, width, height } = this.dots, cell = (share: number, all: number): number => Math.min(all - 1, Math.floor((share - Math.floor(share)) * all)), x = cell(u, width), y = cell(v, height), i = y * width + x;
    let on = this.found.find((c) => x >= c.left && x <= c.right && y >= c.top && y <= c.low);
    if (!on) {
      // Up and down as far as the colour changes slowly, then to both sides as long as all of that stays alike: two columns may begin with the same colour.
      let top = y, low = y, left = x, right = x;
      while (this.same(x, top, x, top - 1)) top--;
      while (this.same(x, low, x, low + 1)) low++;
      const alike = (from: number, to: number): boolean => { for (let k = top; k <= low; k++) if (!this.same(from, k, to, k)) return false; return true; };
      while (alike(left, left - 1)) left--;
      while (alike(right, right + 1)) right++;
      this.found.push(on = { left, right, top, low });
    }
    return { rgb: [...data.subarray(i * 4, i * 4 + 3)], column: `${on.left},${on.top}` };
  }
}
