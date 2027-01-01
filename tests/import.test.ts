import { execFile } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as THREE from 'three';
import { afterEach, describe, expect, test } from 'vitest';
import { importModel } from '../src/assets/import.ts';
import { meshOf, meshes, surfacesOf, type MeshFile } from '../src/assets/mesh.ts';
import { readModel, type Dots, type Face } from '../src/assets/model.ts';
import { checkAsset } from '../src/check/asset.ts';
import { pictureNextTo, readSource } from '../tools/import.ts';
import { readPng } from '../tools/png.ts';
import { cube, drum, glb, pack, png, type Triangle } from './models.ts';
import { box, found, mistakes, recipe, type Json } from './recipes.ts';

const source = { name: 'Test Kit', licence: 'CC0', address: 'https://example.com/kit' }, wanted = { id: 'thing', height: 0.2, source };
const none = (): Dots => { throw new Error('no picture was expected'); };
const volume = (faces: readonly Face[]): number => faces.reduce((n, { corners: [a, b, c] }) => n + a.clone().cross(b).dot(c) / 6, 0);
const sizeOf = (faces: readonly Face[]): number[] => new THREE.Box3().setFromPoints(faces.flatMap((f) => f.corners)).getSize(new THREE.Vector3()).toArray();
const quick = <T>(ms: number, work: () => T): T => { const start = performance.now(), out = work(); expect(performance.now() - start).toBeLessThan(ms); return out; };
const own = new Set(meshes.keys());
afterEach(() => { for (const id of meshes.keys()) if (!own.has(id)) meshes.delete(id); });

describe('reading a model', () => {
  test('faces, colour and size', () => {
    const faces = readModel(glb(cube), none);
    expect(faces).toHaveLength(12);
    expect(new Set(faces.map((f) => f.colour))).toEqual(new Set(['#ff0000']));
    expect(volume(faces)).toBeCloseTo(1);
  });
  test('parts in parts are moved, turned and scaled, and a mirrored one is not inside out', () => {
    const faces = readModel(glb(cube, { more: { nodes: [{ children: [1], translation: [5, 0, 0], scale: [2, 1, 1] }, { mesh: 0, rotation: [0, 0, Math.SQRT1_2, Math.SQRT1_2], scale: [1, 3, 1] }] } }), none);
    sizeOf(faces).forEach((v, k) => expect(v).toBeCloseTo([6, 1, 1][k]!));
    expect(volume(readModel(glb(cube, { more: { nodes: [{ mesh: 0, scale: [-2, 1, 1] }] } }), none))).toBeCloseTo(2);
    expect(volume(readModel(glb(cube, { more: { nodes: [{ mesh: 0, matrix: [0, 0, -1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 7, 7, 7, 1] }] } }), none))).toBeCloseTo(1);
  });
  test('a colour counts light in the file, and as one sees it in ours', () => {
    const [face] = readModel(glb(cube, { more: { materials: [{ pbrMetallicRoughness: { baseColorFactor: [0.2158605, 1, 0, 1] } }] } }), none);
    expect(face!.colour).toBe('#80ff00');
  });
});

/** A chart with three columns, each from light to dark. */
const chart: Dots = (() => {
  const width = 48, height = 32, data = new Uint8Array(width * height * 4), columns = [[240, 200, 80], [80, 160, 240], [250, 250, 250]];
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) data.set([...columns[Math.floor(x / 16)]!.map((v) => Math.round(v * (1 - y / 80))), 255], (y * width + x) * 4);
  return { width, height, data };
})();

describe('from a model to an asset', () => {
  const at = cube.map((_, i): [number, number] => [(Math.floor(i / 4) + 0.5) / 3, 0.1 + (i % 4) * 0.2]);
  test('a column of a colour chart is one look, however many shades of it are used', () => {
    const { mesh, recipe: made } = importModel(glb(cube, { at }), () => chart, wanted), { looks } = made as { looks: Json };
    expect(Object.keys(mesh.faces)).toHaveLength(3);
    expect(Object.keys(looks)).toEqual(Object.keys(mesh.faces));
    expect(Object.values(mesh.faces).map((f) => f.length / 3)).toEqual([4, 4, 4]);
  });
  test('a photo ends as at most twelve looks, soon', () => {
    const many = Array.from({ length: 900 }, (_, i): Triangle => [[i, 0, 0], [i + 1, 0, 0], [i, 1, 0]]), random = (i: number): number => (Math.imul(i + 1, 2654435761) >>> 8) & 255, photo: Dots = { width: 64, height: 64, data: Uint8Array.from({ length: 64 * 64 * 4 }, (_, i) => random(i)) };
    const { mesh } = quick(3000, () => importModel(glb(many, { at: many.map((_, i) => [random(i) / 256, random(i + 7000) / 256]) }), () => photo, { ...wanted, height: 0.004 }));
    expect(Object.keys(mesh.faces).length).toBeLessThanOrEqual(12);
  });
  test('the first recipe has the size that was asked for, and no faults', () => {
    const { mesh, recipe: made } = importModel(glb(cube), none, wanted);
    expect((made as { card: Json }).card).toMatchObject({ size: [0.2, 0.2, 0.2], source });
    expect(meshes.has('thing')).toBe(false); // looked at for a moment only
    meshes.set('thing', mesh);
    expect(checkAsset('thing', made)).toEqual([]);
  });
  test('points are shared and rounded to a tenth of a millimetre', () => {
    const { mesh } = importModel(glb(cube), none, wanted);
    expect(mesh.points).toHaveLength(8 * 3);
    expect([...new Set(mesh.points)].sort((a, b) => a - b)).toEqual([-1000, 0, 1000, 2000]);
  });
  test('the walls between two bodies that touch are left out', () => {
    const next = cube.map((t) => t.map(([x, y, z]) => [x! + 1, y, z]) as unknown as Triangle), two = glb([...cube, ...next], { more: { meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1 }, { attributes: { POSITION: 0 }, indices: 2 }] }], accessors: [{ bufferView: 0, componentType: 5126, count: 72, type: 'VEC3' }, { bufferView: 1, componentType: 5121, count: 36, type: 'SCALAR' }, { bufferView: 1, byteOffset: 36, componentType: 5121, count: 36, type: 'SCALAR' }] } });
    // Numbers of the corners, 0 to 71, where the places in a chart would be.
    const json = JSON.parse(new TextDecoder().decode(two.subarray(20, 20 + new DataView(two.buffer, two.byteOffset).getUint32(12, true)))) as { bufferViews: Json[] }, shapes = Buffer.from(new Float32Array([...cube, ...next].flat(2)).buffer);
    json.bufferViews = [{ buffer: 0, byteLength: shapes.length }, { buffer: 0, byteOffset: shapes.length, byteLength: 72 }];
    const { mesh } = importModel(pack(json, Buffer.concat([shapes, Uint8Array.from({ length: 72 }, (_, i) => i)])), none, wanted);
    expect(Object.values(mesh.faces).flat()).toHaveLength(20 * 3);
  });
  test('what has no height, or would be too long, is refused', () => {
    const flat: Triangle[] = [[[0, 0, 0], [1, 0, 0], [0, 0, 1]]];
    expect(() => importModel(glb(flat), none, wanted)).toThrow(/flat or has no size/);
    expect(() => importModel(glb([[[0, 0, 0], [1000, 0, 0], [0, 1, 0]]]), none, wanted)).toThrow(/more than 6 metres long; give a smaller --height/);
  });
});

describe('surfaces', () => {
  const surface = (triangles: readonly Triangle[], round?: number): THREE.BufferGeometry => { meshes.set('thing', importModel(glb(triangles), none, { ...wanted, height: 2 }).mesh); return surfacesOf('thing', round)[0]!.geometry; };
  test('what is meant to be round becomes round', () => {
    const p = surface(drum(12)).getAttribute('position'), far = Array.from({ length: p.count }, (_, i) => Math.hypot(p.getX(i), p.getZ(i)));
    expect(Math.min(...far)).toBeGreaterThan(0.99); // the middle of a flat side would lie at 0.966
    expect(Math.max(...far)).toBeLessThan(1.01);
    const flat = surface(drum(12), 20).getAttribute('position');
    expect(Math.min(...Array.from({ length: flat.count }, (_, i) => Math.hypot(flat.getX(i), flat.getZ(i))))).toBeCloseTo(0.966, 2);
  });
  test('a cube keeps its flat sides and sharp edges', () => {
    const g = surface(cube), n = g.getAttribute('normal'), p = g.getAttribute('position');
    for (let i = 0; i < n.count; i++) expect(Math.max(...[n.getX(i), n.getY(i), n.getZ(i)].map(Math.abs))).toBeCloseTo(1);
    expect(new THREE.Box3().setFromBufferAttribute(p as THREE.BufferAttribute).getSize(new THREE.Vector3()).toArray().map((v) => Math.round(v * 1000))).toEqual([2000, 2000, 2000]);
  });
  test('every call gives shapes of their own', () => {
    surface(cube).translate(9, 9, 9);
    expect(surfacesOf('thing')[0]!.geometry.getAttribute('position').getX(0)).toBeLessThan(5);
  });
});

describe('broken and hostile models', () => {
  const says = (bytes: Uint8Array, picture: () => Dots = none): string => { try { readModel(bytes, picture); return ''; } catch (e) { return (e as Error).message; } };
  const bad = (more: Json): string => says(glb(cube, { more }));
  const shape = (own: Json): Json => ({ meshes: [{ primitives: [{ attributes: { POSITION: 0 }, ...own }] }] }), points = (own: Json): Json => ({ accessors: [{ bufferView: 0, componentType: 5126, count: 36, type: 'VEC3', ...own }] });
  test('no model at all', () => {
    for (const bytes of [new Uint8Array(), Buffer.from('{"asset": {"version": "2.0"}}'), Buffer.from('<html>not found, really not found</html>')]) expect(says(bytes)).toMatch(/it is no \.glb file/);
    const old = Buffer.from(glb(cube));
    old.writeUInt32LE(1, 4);
    expect(says(old)).toMatch(/not glTF version 2/);
    expect(says(pack('{"scenes": '))).toMatch(/its first part is broken/);
    expect(says(pack('[]'))).toMatch(/This model cannot be read/);
  });
  test('cut off at any place', () => {
    const whole = glb(cube);
    for (let n = 0; n < whole.length; n += 7) expect(says(whole.subarray(0, n)), `${n} bytes`).toMatch(/^This model cannot be read: /);
  });
  test('spoiled at random: a plain message, or a model with real numbers', () => {
    const at = cube.map((): [number, number] => [0.2, 0.2]), good = glb(cube, { at });
    let roll = 7;
    const dice = (n: number): number => { roll = (Math.imul(roll, 1103515245) + 12345) >>> 0; return (roll >>> 8) % n; };
    for (let i = 0; i < 400; i++) {
      const bytes = Buffer.from(good);
      for (let k = 0; k <= dice(3); k++) bytes[dice(bytes.length)] = dice(256);
      try { for (const f of readModel(bytes, () => chart)) for (const v of f.corners) expect(Number.isFinite(v.x + v.y + v.z)).toBe(true); } catch (e) { expect((e as Error).message, `round ${i}`).toMatch(/^This model cannot be read: /); }
    }
  });
  test('numbers that point outside', () => {
    expect(bad(points({ count: 37 }))).toMatch(/a list of numbers does not fit/);
    expect(bad(points({ byteOffset: 1e9 }))).toMatch(/a list of numbers does not fit/);
    expect(bad({ bufferViews: [{ buffer: 0, byteOffset: 64, byteLength: 1e9 }] })).toMatch(/in another file, or cut off/);
    expect(bad({ nodes: [{ mesh: 5 }] })).toMatch(/names a shape that is not there/);
    expect(bad({ scenes: [{ nodes: [3] }] })).toMatch(/names a part that is not there/);
    expect(bad(points({ componentType: 9 }))).toMatch(/numbers of an unknown kind/);
    expect(bad(points({ type: 'constructor' }))).toMatch(/does not fit/);
    expect(says(glb([[[0, 0, 0], [NaN, 0, 0], [0, 1, 0]]]))).toMatch(/a number is not finite/);
  });
  test('what we cannot read is named, with what to do', () => {
    expect(bad({ extensionsRequired: ['KHR_draco_mesh_compression'] })).toMatch(/packed with KHR_draco_mesh_compression; export it without compression/);
    expect(bad(shape({ mode: 5 }))).toMatch(/plain triangles/);
    expect(bad(shape({ mode: 1 }))).toMatch(/no faces in it/);
    expect(bad(shape({ attributes: {} }))).toMatch(/a shape has no points/);
  });
  test('parts that hold each other, and things used again and again, end soon', () => {
    quick(1000, () => expect(bad({ nodes: [{ children: [0] }] })).toMatch(/hold each other without end/));
    quick(1000, () => expect(bad({ nodes: [{ children: Array<number>(50_000).fill(0) }] })).toMatch(/hold each other without end, or are too many/));
    quick(3000, () => expect(bad({ scenes: [{ nodes: Array<number>(9000).fill(0) }] })).toMatch(/more than 60000 faces/));
    // Points without faces: nothing to see, but each time read anew.
    const many = 20_000, one = { attributes: { POSITION: 0 }, indices: 1 };
    quick(3000, () => expect(says(pack({ scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }], meshes: [{ primitives: Array(5000).fill(one) }], accessors: [{ bufferView: 0, componentType: 5126, count: many, type: 'VEC3' }, { bufferView: 0, componentType: 5125, count: 0, type: 'SCALAR' }], bufferViews: [{ buffer: 0, byteLength: many * 12 }] }, Buffer.alloc(many * 12)))).toMatch(/again and again/));
  });
  test('only a picture next to the model is opened', () => {
    const folder = mkdtempSync(join(tmpdir(), 'model-')), model = join(folder, 'a.glb');
    try {
      for (const from of ['../secret.png', '/etc/passwd', 'x/../../secret.png', '%2e%2e/secret.png', 'file:///etc/passwd', 'https://example.com/a.png', 'data:image/png;base64,AAAA']) expect(() => pictureNextTo(model, from), from).toThrow(/is not in its folder; export it with its pictures inside/);
      expect(() => pictureNextTo(model, 'none.png')).toThrow(/there is no such file next to it/);
      expect(() => pictureNextTo(model, '.')).toThrow(/there is no such file|not in its folder/);
      writeFileSync(join(folder, 'my chart.png'), png(1, 1, Uint8Array.from([0, 9, 8, 7])));
      expect([...pictureNextTo(model, 'my%20chart.png').data]).toEqual([9, 8, 7, 255]);
    } finally { rmSync(folder, { recursive: true }); }
  });
});

describe('the picture with the colours', () => {
  const colours = ({ data }: Dots): number[] => [...data].filter((_, i) => i % 4 < 3);
  test('of every kind', () => {
    expect(colours(readPng(png(2, 1, Uint8Array.from([0, 1, 2, 3, 4, 5, 6]))))).toEqual([1, 2, 3, 4, 5, 6]);
    expect(colours(readPng(png(1, 1, Uint8Array.from([0, 1, 2, 3, 99]), { kind: 6 })))).toEqual([1, 2, 3]);
    expect(colours(readPng(png(2, 1, Uint8Array.from([0, 50, 200]), { kind: 0 })))).toEqual([50, 50, 50, 200, 200, 200]);
    expect(colours(readPng(png(1, 1, Uint8Array.from([0, 50, 99]), { kind: 4 })))).toEqual([50, 50, 50]);
    expect(colours(readPng(png(1, 1, Uint8Array.from([0, 10, 99, 20, 99, 30, 99]), { depth: 16 })))).toEqual([10, 20, 30]);
    for (const [depth, row] of [[1, 0b01000000], [2, 0b00010000], [4, 0b00000001]] as const) expect(colours(readPng(png(2, 1, Uint8Array.from([0, row]), { depth, kind: 3, palette: [1, 2, 3, 4, 5, 6] }))), `${depth}`).toEqual([1, 2, 3, 4, 5, 6]);
  });
  test('each row written as the difference to its neighbours', () => {
    const rows = [[0, 10, 20], [1, 10, 10], [2, 5, 5], [3, 10, 10], [4, 1, 1]], out = colours(readPng(png(2, 5, Uint8Array.from(rows.flat()), { kind: 0 }))).filter((_, i) => i % 3 === 0);
    expect(out).toEqual([10, 20, 10, 20, 15, 25, 17, 31, 18, 32]);
  });
  test('broken ones', () => {
    const good = png(4, 4, new Uint8Array(4 * 13));
    const ends = 12 + 4; // the last chunk and a checksum, which nobody needs
    for (let n = 0; n < good.length - ends; n++) expect(() => readPng(good.subarray(0, n)), `${n} bytes`).toThrow(/^The picture with the colours cannot be read: /);
    expect(() => readPng(png(60_000, 60_000, new Uint8Array(9)))).toThrow(/may be at most 4096/);
    expect(() => readPng(png(4, 4, new Uint8Array(9)))).toThrow(/cut off/);
    expect(() => readPng(png(4, 4, new Uint8Array(5e6)))).toThrow(/broken/); // far more than its size says
    expect(() => readPng(png(4, 4, new Uint8Array(52), { woven: 1 }))).toThrow(/interlaced/);
    expect(() => readPng(png(4, 4, new Uint8Array(52), { kind: 5 }))).toThrow(/unknown kind/);
  });
});

describe('a recipe with a mesh', () => {
  const part = { kind: 'mesh', mesh: 'thing', at: [0, 0.005, 0] }, file: MeshFile = { points: [0, 0, 0, 1000, 0, 0, 0, 1000, 0, 0, 0, 1000], faces: { wood: [0, 2, 1, 0, 1, 3, 0, 3, 2, 1, 2, 3] } };
  const withMesh = (mesh: unknown, more: Json = {}): string => { meshes.set('thing', mesh); return found(recipe({ card: { source, size: [0.1, 0.11, 0.1], ...more }, parts: [part] })); };
  test('is a part like any other', () => {
    expect(withMesh(file)).toBe('');
    expect(found(recipe({ card: { source }, parts: [{ ...part, name: 'body', at: [0, 0.3, 0] }, box] }))).toMatch(/hangs .* cm away from all other parts/);
  });
  test('needs to say who made it', () => {
    meshes.set('thing', file);
    expect(mistakes(recipe({ parts: [part] })).join()).toMatch(/card\.source: is missing, and a mesh needs it/);
    expect(withMesh(file, { source: { name: 'Kit', licence: 'CC0', address: 'javascript:alert(1)' } })).toMatch(/card\.source\.address/);
    expect(withMesh(file, { source: { name: 'Kit', address: source.address } })).toMatch(/card\.source\.licence: is missing/);
  });
  test('names that stand for nothing', () => {
    meshes.set('burgers', file);
    expect(mistakes(recipe({ card: { source }, parts: [{ ...part, mesh: 'burgerz' }] })).join()).toMatch(/parts\[0\]\.mesh: there is no mesh "burgerz".*set parts\[0\]\.mesh to "burgers?"/);
    for (const mesh of ['constructor', '../../package']) expect(mistakes(recipe({ card: { source }, parts: [{ ...part, mesh }] })).join()).toMatch(/there is no mesh/);
    expect(withMesh({ ...file, faces: { ...file.faces, pink: [0, 1, 2] } })).toMatch(/there is no look "pink".*add "pink"/);
  });
  test('a mesh file with mistakes gives a message and harms no other', () => {
    for (const [broken, why] of [
      [{ ...file, faces: { wood: [0, 1, 99] } }, /a face names a point that is not there/], [{ ...file, faces: {} }, /0 faces/], [{ ...file, points: [0, 0, 0.5, 1, 1, 1, 2, 2, 2] }, /points\.2/], [{ ...file, points: [0, 0, 1e9, 1, 1, 1, 2, 2, 2] }, /points\.2/],
      [{ ...file, faces: { wood: [0, 1] } }, /faces\.wood/], [{ ...file, faces: { 'a b': [0, 1, 2] } }, /mistake/], [{ ...file, more: 1 }, /mistake/], [[], /mistake/],
      [{ ...file, faces: Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`c${i}`, [0, 1, 2]])) }, /30 looks/],
    ] as const) { expect(withMesh(broken), JSON.stringify(broken).slice(0, 80)).toMatch(/parts\[0\]\.mesh: the file assets\/meshes\/thing\.json has a mistake/); expect(withMesh(broken)).toMatch(why); }
    expect(mistakes(recipe())).toEqual([]);
  });
  test('thousands of faces at one edge do not hang the page', () => {
    const count = 15_000, points = [0, 0, 0, 0, 1000, 0], faces: number[] = [];
    for (let i = 0; i < count; i++) { points.push(Math.round(5000 * Math.cos(i)), 500, Math.round(5000 * Math.sin(i))); faces.push(0, 1, i + 2); }
    meshes.set('thing', { points, faces: { wood: faces } });
    quick(2000, () => surfacesOf('thing'));
  });
  test('those in the library stay within their limits and say where they come from', () => {
    for (const id of own) expect(() => meshOf(id), id).not.toThrow();
  });
});

describe('the command', () => {
  const run = (...args: string[]): Promise<string> => new Promise((done) => { execFile('node', ['tools/cli.ts', 'asset', 'import', ...args], (_, text, more) => done(text + more)); });
  const from = 'Kit, CC0, https://example.com/kit';
  test('name, licence and address', () => {
    expect(readSource('Food, Kit and more by Somebody, CC BY 4.0, https://example.com/a')).toEqual({ name: 'Food, Kit and more by Somebody', licence: 'CC BY 4.0', address: 'https://example.com/a' });
    for (const text of [undefined, '', 'Kit', 'Kit, CC0', 'CC0, https://example.com', 'Kit, CC0, example.com', 'Kit, CC0, javascript:alert(1)']) expect(() => readSource(text), text).toThrow(/--source needs name, licence and address/);
  });
  test('never writes over an asset, or outside the folder', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'model-')), file = join(folder, 'a.glb');
    writeFileSync(file, glb(cube));
    try {
      const [there, outside, small, lost] = await Promise.all([run(file, '--id', 'mug', '--height', '0.2', '--source', from), run(file, '--id', '../mug', '--height', '0.2', '--source', from), run(file, '--id', 'newThing', '--height', '-1', '--source', from), run(join(folder, 'b.glb'), '--id', 'newThing', '--height', '0.2', '--source', from)]);
      expect(there).toMatch(/assets\/mug\.json is there already; choose another --id/);
      expect(outside).toMatch(/--id needs one word/);
      expect(small).toMatch(/--height needs a number above zero|ambiguous/);
      expect(lost).toMatch(/Cannot read the file/);
      expect(existsSync('assets/newThing.json') || existsSync('assets/meshes/newThing.json')).toBe(false);
    } finally { rmSync(folder, { recursive: true }); }
  });
});
