import * as THREE from 'three';
import { TONE, mix, type Tone } from './looks.ts';
import { MOST, meshes, surfacesOf, type MeshFile } from './mesh.ts';
import { readModel, type Dots, type Face } from './model.ts';

// Turns a free 3D model into an asset: its shape as a mesh file, and a first recipe to go on from. See docs/ASSETS-MORE.md.

export interface Wanted { id: string; height: number; source: { name: string; licence: string; address: string } }
/** More colours than this make a picture restless, so those most alike become one. */
const COLOURS = 12;
/** So many colours are compared each with each. What has more, such as a model with a photo on it, is first sorted into these. */
const COMPARED = 60;
/** How far apart two colours look, about 0 to 1: below ALIKE they are one look, below CLOSE one of our tones will do. */
const ALIKE = 0.035, CLOSE = 0.045;
/** Words for colours that are none of our tones. */
const WORDS = { gold: '#ffd060', white: '#ffffff', black: '#38383d', grey: '#8b8f9f', brown: '#7a4a35', chocolate: '#4a3833', orange: '#ff8a44', peach: '#f2b48a', pink: '#ee90d4', purple: '#8a62d8', lilac: '#a8b0d8', green: '#52b886', forest: '#3d8f6e', sky: '#8fb4e6', violet: '#5e50b8' };

const channels = (hex: string): number[] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
/** A colour as the eye orders them: how light, how red or green, how yellow or blue (Oklab). */
function eye(hex: string): THREE.Vector3 {
  const [r, g, b] = channels(hex).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)) as [number, number, number];
  const [l, m, s] = [0.4122 * r + 0.5363 * g + 0.0815 * b, 0.2119 * r + 0.6807 * g + 0.1074 * b, 0.0883 * r + 0.2817 * g + 0.63 * b].map(Math.cbrt) as [number, number, number];
  return new THREE.Vector3(0.2105 * l + 0.7936 * m - 0.0041 * s, 1.978 * l - 2.4286 * m + 0.4506 * s, 0.0259 * l + 0.7828 * m - 0.8087 * s);
}
export const apart = (a: string, b: string): number => eye(a).distanceTo(eye(b));
const nearestOf = <K extends string>(colour: string, all: Record<K, string>): K => (Object.keys(all) as K[]).sort((a, b) => apart(colour, all[a]) - apart(colour, all[b]))[0]!;
const TONES = Object.fromEntries(Object.entries(TONE).map(([name, [light]]) => [name, light])) as Record<Tone, string>;

interface Paint { colour: string; area: number; faces: Face[] }
const areaOf = ({ corners: [a, b, c] }: Face): number => b.clone().sub(a).cross(c.clone().sub(a)).length() / 2;

/** One look for each column of a chart, and one for those that nobody can tell apart. */
function paints(faces: readonly Face[]): Paint[] {
  const columns = new Map<string, Face[]>();
  for (const f of faces) { const list = columns.get(f.column); if (list) list.push(f); else columns.set(f.column, [f]); }
  const light = (c: string): number => channels(c).reduce((n, v) => n + v, 0);
  let all = [...columns.values()].map((list): Paint => {
    // A column runs from light to dark, as if it were lit. We light it ourselves, so its look is the lighter part of what is used.
    const sorted = list.map((f) => f.colour).sort((a, b) => light(a) - light(b));
    return { colour: sorted[Math.floor((sorted.length * 2) / 3)]!, area: list.reduce((n, f) => n + areaOf(f), 0), faces: list };
  }).sort((a, b) => b.area - a.area);
  const join = (a: Paint, b: Paint): void => { a.area += b.area; for (const f of b.faces) a.faces.push(f); };
  if (all.length > COMPARED) {
    const first = all.slice(0, COMPARED), eyes = first.map((p) => eye(p.colour));
    for (const p of all.slice(COMPARED)) { const own = eye(p.colour), far = eyes.map((e) => e.distanceToSquared(own)); join(first[far.indexOf(Math.min(...far))]!, p); }
    all = first;
  }
  for (;;) {
    let best = Infinity, pair: [number, number] = [0, 0];
    all.forEach((a, i) => all.slice(i + 1).forEach((b, k) => { const far = apart(a.colour, b.colour); if (far < best) { best = far; pair = [i, i + 1 + k]; } }));
    if (!(best < ALIKE || (all.length > COLOURS && best < Infinity))) return all;
    const [a, b] = pair.map((i) => all[i]!) as [Paint, Paint];
    join(a, b);
    all = all.filter((p) => p !== b);
  }
}

/** Names and recipe of each look. The closest colour gets a tone; another that is close to the same tone keeps its own, or the two would become one. */
function looksOf(all: readonly Paint[]): { name: string; look: object }[] {
  const tones = all.map(({ colour }) => { const tone = nearestOf(colour, TONES); return { tone, far: apart(colour, TONES[tone]) }; }), names = new Set<string>();
  return all.map(({ colour }, i) => {
    const { tone, far } = tones[i]!, ours = far < CLOSE && !tones.some((t, k) => t.tone === tone && (t.far < far || (t.far === far && k < i))), word = ours ? tone : nearestOf(colour, WORDS);
    let name: string = word;
    for (let n = 2; names.has(name) || (!ours && Object.hasOwn(TONE, name)); n++) name = `${word}${n}`;
    names.add(name);
    return { name, look: ours ? { tone } : { color: colour, shade: mix(colour, '#2a2140', 0.28) } };
  });
}

/** Points that several faces use are written once, and what no eye can see is left out. */
function welded(all: readonly Paint[], names: readonly string[], height: number): MeshFile {
  const faces = all.flatMap((p) => p.faces), box = new THREE.Box3().setFromPoints(faces.flatMap((f) => f.corners)), middle = box.getCenter(new THREE.Vector3()), k = (height * 1e4) / (box.max.y - box.min.y);
  if (!(k > 0 && k < Infinity)) throw new Error('This model is flat or has no size, so it cannot be made as high as you want');
  const points: number[] = [], spots = new Map<string, number>();
  const spot = (v: THREE.Vector3): number => {
    const at = [(v.x - middle.x) * k, (v.y - box.min.y) * k, (v.z - middle.z) * k].map(Math.round) as [number, number, number];
    // Two that should be one may be rounded to neighbours.
    for (const x of [0, -1, 1]) for (const y of [0, -1, 1]) for (const z of [0, -1, 1]) { const found = spots.get(`${at[0] + x} ${at[1] + y} ${at[2] + z}`); if (found !== undefined) return found; }
    if (at.some((n) => Math.abs(n) > MOST.reach)) throw new Error(`At this height the model is more than ${MOST.reach / 1e4} metres long; give a smaller --height`);
    spots.set(at.join(' '), points.length / 3);
    return points.push(...at) / 3 - 1;
  };
  const rows = faces.map((f) => ({ f, at: f.corners.map(spot) as [number, number, number] })).filter(({ at: [a, b, c] }) => a !== b && b !== c && a !== c);
  // Two bodies that touch, such as the slices of a cake, have a wall each where they meet.
  const walls = new Map<string, Face[]>(), key = (at: readonly number[]): string => [...at].sort((a, b) => a - b).join(' ');
  for (const { f, at } of rows) { const wall = walls.get(key(at)); if (wall) wall.push(f); else walls.set(key(at), [f]); }
  const kept = rows.filter(({ at }) => new Set(walls.get(key(at))!.map((f) => f.of)).size === 1);
  if (kept.length > MOST.faces) throw new Error(`This model has ${kept.length} faces, more than ${MOST.faces}; make it simpler in a 3D program first, for example with "decimate" in Blender`);
  const own = new Map(all.flatMap((p, i) => p.faces.map((f) => [f, names[i]!] as const))), out: MeshFile = { points: [], faces: Object.fromEntries(names.map((n) => [n, [] as number[]])) }, moved = new Map<number, number>();
  for (const { f, at } of kept) for (const i of at) {
    if (!moved.has(i)) { moved.set(i, out.points.length / 3); out.points.push(...points.slice(i * 3, i * 3 + 3)); }
    out.faces[own.get(f)!]!.push(moved.get(i)!);
  }
  out.faces = Object.fromEntries(Object.entries(out.faces).filter(([, list]) => list.length));
  return out;
}

const round = (v: number, by = 1000): number => Math.round(v * by) / by + 0;
/** The mesh and a first recipe. What only a person can say is left to be filled in: when one needs it, more words, and the ways to use it. */
export function importModel(bytes: Uint8Array, picture: (from: string | Uint8Array) => Dots, { id, height, source }: Wanted): { mesh: MeshFile; recipe: object } {
  const all = paints(readModel(bytes, picture)), looks = looksOf(all), mesh = welded(all, looks.map((l) => l.name), height), before = meshes.get(id);
  meshes.set(id, mesh);
  try {
    const geometries = surfacesOf(id).map((s) => s.geometry), box = geometries.reduce((b, g) => b.union(new THREE.Box3().setFromBufferAttribute(g.getAttribute('position') as THREE.BufferAttribute)), new THREE.Box3()), size = box.getSize(new THREE.Vector3()).toArray(), far = Math.max(...size);
    // What touches the ground, for the shadow.
    const foot = new THREE.Box3().setFromPoints(Array.from({ length: mesh.points.length / 3 }, (_, i) => new THREE.Vector3().fromArray(mesh.points, i * 3).divideScalar(1e4)).filter((p) => p.y < height * 0.3)), wide = foot.getSize(new THREE.Vector3()), at = foot.getCenter(new THREE.Vector3());
    const outline = far > 0.6 ? 0.0158 : far > 0.12 ? 0.0115 : 0.008, words = id.replace(/([a-z])([A-Z0-9])/g, '$1 $2').toLowerCase().split(' ');
    return { mesh, recipe: {
      $schema: '../asset.schema.json',
      card: { what: `${words.join(' ').replace(/^./, (c) => c.toUpperCase())}.`, when: 'say here when a picture needs it', words, source, size: size.map((v) => round(v)), front: 'the side towards the viewer', stands: [far > 0.6 ? 'floor' : 'table'], ways: [] },
      lines: { outline, edge: round(outline / 2, 1e4), fold: round(outline / 2, 1e4) },
      looks: Object.fromEntries(looks.filter((l) => l.name in mesh.faces).map((l) => [l.name, l.look])),
      // A little above the ground, or its outline is lost there.
      parts: [{ kind: 'mesh', name: 'body', mesh: id, at: [0, round(Math.max(0, -box.min.y) + 0.005, 1e4), 0] }, { kind: 'shadow', shape: { ellipse: [round(wide.x * 0.56 + 0.01), round(wide.z * 0.56 + 0.01)] }, at: [round(at.x), 0, round(at.z)] }],
    } };
  } finally { if (before === undefined) meshes.delete(id); else meshes.set(id, before); }
}
