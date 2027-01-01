import * as THREE from 'three';
import { TooLong, propOf } from '../assets/build.ts';
import { formulas } from '../assets/formula.ts';
import { meshOf } from '../assets/mesh.ts';
import { LIMITS, RecipeError, type Part, type Recipe } from '../assets/recipe.ts';
import { Ink, Surface } from '../engine/surface.ts';
import { pathOf, set, type Finding } from './finding.ts';
import { against } from './mistakes.ts';
import { heightsAt, nearestOn, thingOf, type Faces, type Thing } from './solid.ts';

// What is wrong with an asset that its file alone does not show: it is built, once as it is and once for every choice, and measured.

type Path = PropertyKey[];
/** `lift`: how far the picture brings it towards the eye, in metres. */
interface Piece { path: Path; kind: string; object: THREE.Object3D; thing: Thing; flat: boolean; lift: number; sign: boolean }
/** Metres between a patch or a line and its surface, and between a contact and its own: as tight as the approved assets allow. */
const LIES = 0.004, TOUCHES = 0.014;
/** Small cubes in the grid that finds what hangs together, so that it stays small. */
const CUBES = 400_000;

const cm = (v: number): number => Math.round(v * 1000) / 10;
const metres = (v: number): number => Math.round(v * 1000) / 1000 + 0;
const at = (o: THREE.Object3D): THREE.Vector3 => o.getWorldPosition(new THREE.Vector3());

/** As it is, and with each option set to its other values, one at a time. */
const variantsOf = ({ options }: Recipe): Record<string, unknown>[] => [{}, ...Object.entries(options).flatMap(([name, o]) =>
  (o.type === 'choice' ? o.of : o.type === 'yes/no' ? [true, false] : o.type === 'number' ? [o.min, o.max].filter((v) => v !== undefined) : []).filter((v) => v !== o.default).map((v) => ({ [name]: v })))];

/** A mesh names its looks itself. */
const looksOfMeshes = (parts: readonly Part[]): string[] => parts.flatMap((p) => (p.kind === 'group' ? looksOfMeshes(p.parts) : p.kind === 'mesh' ? Object.keys(meshOf(p.mesh).faces) : []));

/** Does a ray meet any of them? */
function hits(from: THREE.Vector3, way: THREE.Vector3, things: readonly Thing[]): boolean {
  const ray = new THREE.Ray(from, way), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), spot = new THREE.Vector3();
  return things.some(({ faces }) => faces.some(({ points, box, glass = false }) => {
    if (!box.containsPoint(from) && !ray.intersectBox(box, spot)) return false;
    // Seen from the eye, so the ray must leave a face of glass through its front.
    for (let i = 0; i < points.length; i += 9) if (ray.intersectTriangle(a.fromArray(points, i), c.fromArray(points, i + 6), b.fromArray(points, i + 3), glass, spot)) return true;
    return false;
  }));
}

/** From where a picture is taken: all round, a little from below to high above. */
const VIEWS = [-4, 14, 50, 88].flatMap((pitch) => Array.from({ length: pitch > 60 ? 1 : 8 }, (_, i) => new THREE.Vector3().setFromSphericalCoords(1, ((90 - pitch) * Math.PI) / 180, (i * Math.PI) / 4)));
/** Is any of `count` spots on it, spread over all its faces, open to the eye? */
function isSeen({ thing, flat, lift }: Piece, solids: readonly Thing[], count: number, watch: () => void): boolean {
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), all = thing.faces.reduce((n, f) => n + f.points.length / 9, 0);
  for (let k = 0; k < Math.min(count, all); k++) {
    let i = Math.floor(((k * 0.6180339887) % 1) * all), f = 0;
    while (i >= thing.faces[f]!.points.length / 9) i -= thing.faces[f++]!.points.length / 9;
    const { points } = thing.faces[f]!;
    a.fromArray(points, i * 9); b.fromArray(points, i * 9 + 3); c.fromArray(points, i * 9 + 6);
    const middle = a.clone().add(b).add(c).divideScalar(3), out = b.sub(a).cross(c.sub(a)).normalize();
    watch();
    for (const way of [...(out.y > -0.2 && out.lengthSq() ? [out] : []), ...VIEWS]) if ((flat || way === out || way.dot(out) > 0.05) && !hits(middle.clone().addScaledVector(way, lift), way, solids)) return true;
  }
  return !all;
}

/** Is a point inside any of them? An odd number of faces then lies above it. */
const isIn = (things: readonly Thing[], p: THREE.Vector3): boolean => things.some(({ name, faces }) => faces.some((f) => f.box.containsPoint(p) && heightsAt({ name, faces: [f], box: f.box }, p.x + 1.3e-5, p.z + 1.7e-5).filter((y) => y > p.y).length % 2 === 1));

/** Which pieces hang together: their faces are marked in a grid of small cubes, and pieces in the same or the next cube touch. Gives each piece the number of its cluster. */
function clusters(things: readonly Thing[], cell: number, watch: () => void): number[] {
  const own = things.map((_, i) => i), top = (i: number): number => { while (own[i] !== i) i = own[i] = own[own[i]!]!; return i; };
  const cubes = new Map<number, number>(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), key = (x: number, y: number, z: number): number => (x + 4096) * 67108864 + (y + 4096) * 8192 + z + 4096;
  for (const [i, { faces }] of things.entries()) for (const { points } of faces) for (let t = 0; t < points.length; t += 9) {
    if (t % 900 === 0) watch();
    if (cubes.size > CUBES) { if (cell < 0.01) return clusters(things, cell * 1.6, watch); throw new TooLong('it has too much surface'); } // what is as large as a wardrobe may have larger cubes
    // From an end of the shortest side, so that a sliver takes few steps.
    const side = (k: number): number => Math.hypot(points[t + k]! - points[t + (k + 3) % 9]!, points[t + k + 1]! - points[t + (k + 4) % 9]!, points[t + k + 2]! - points[t + (k + 5) % 9]!), first = side(0) <= side(3) ? (side(0) <= side(6) ? 0 : 6) : side(3) <= side(6) ? 3 : 6;
    a.fromArray(points, t + first); b.fromArray(points, t + (first + 3) % 9).sub(a); c.fromArray(points, t + (first + 6) % 9).sub(a);
    const nu = Math.ceil(b.length() / cell / 0.7) || 1, nv = Math.ceil(c.length() / cell / 0.7) || 1;
    for (let u = 0, last = -1; u <= nu; u++) for (let v = 0; v <= nv * (1 - u / nu) + 1e-9; v++) {
      const k = key(Math.floor((a.x + (b.x * u) / nu + (c.x * v) / nv) / cell), Math.floor((a.y + (b.y * u) / nu + (c.y * v) / nv) / cell), Math.floor((a.z + (b.z * u) / nu + (c.z * v) / nv) / cell));
      if (k === last) continue;
      const before = cubes.get(last = k);
      if (before === undefined) cubes.set(k, i); else if (before !== i) own[top(i)] = top(before);
    }
  }
  // Most already share cubes. Of those that do not, one side lies outside the largest cluster, so only such cubes look at the next ones.
  const many = things.map(() => 0);
  for (const i of cubes.values()) many[top(i)]!++;
  const main = many.indexOf(Math.max(...many)), rest = new Set(things.map((_, i) => i).filter((i) => top(i) !== main));
  if (rest.size) for (const [k, i] of cubes) if (rest.has(i)) for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) for (const dz of [-1, 0, 1]) { const j = cubes.get(k + dx * 67108864 + dy * 8192 + dz); if (j !== undefined) own[top(j)] = top(i); }
  return own.map((_, i) => top(i));
}

/** The shortest way from a thing to others, measured from some of its corners. */
function wayTo(thing: Thing, others: readonly Thing[]): THREE.Vector3 {
  let best = new THREE.Vector3(9, 0, 0);
  const p = new THREE.Vector3(), all = thing.faces.reduce((n, f) => n + f.points.length / 3, 0), step = 3 * Math.max(1, Math.floor(all / 150)), rest: Thing = { name: '', faces: others.flatMap((o) => o.faces), box: new THREE.Box3() };
  for (const { points } of thing.faces) for (let i = 0; i < points.length; i += step) { const way = nearestOn(rest, p.fromArray(points, i)).sub(p); if (way.length() < best.length()) best = way; }
  return best;
}

/** Some of its corners, spread over all of it. */
function cornersOf({ faces }: Thing, count: number): THREE.Vector3[] {
  const all = faces.reduce((n, f) => n + f.points.length / 3, 0), step = Math.max(1, Math.floor(all / count)), out: THREE.Vector3[] = [];
  let i = 0;
  for (const { points } of faces) { for (; i < points.length / 3; i += step) out.push(new THREE.Vector3().fromArray(points, i * 3)); i -= points.length / 3; }
  return out;
}

/** One number for how everything stands and looks, to know a variant that only has other colours. */
function printOf(things: readonly Thing[], spots: readonly THREE.Object3D[]): string {
  let h = 17, n = 0;
  const add = (v: Float32Array): void => { const bits = new Uint32Array(v.buffer, v.byteOffset, v.length); n += v.length; for (let i = 0; i < bits.length; i++) h = (Math.imul(h, 0x01000193) ^ bits[i]!) | 0; };
  for (const t of things) for (const f of t.faces) add(f.points);
  for (const s of spots) add(new Float32Array(s.matrixWorld.elements));
  return `${h} ${n} ${spots.length}`;
}

/** Reads, builds and measures a recipe. Empty when nothing is wrong. `patience`: after so many milliseconds it says that there is too much to measure. */
export function checkAsset(id: string, input: unknown, patience: number = LIMITS.patience): Finding[] {
  const end = performance.now() + patience, watch = (): void => { if (performance.now() > end) throw new TooLong('takes too long'); };
  let def;
  try { def = propOf(id, input, () => end); } catch (e) { if (e instanceof RecipeError) return e.mistakes; throw e; }
  const recipe = def.recipe!, { card } = recipe, stands = card.stands.some((s) => s === 'floor' || s === 'table'), out = new Map<string, Finding>(), hidden = new Map<string, { piece: Piece; seen: boolean; way: THREE.Vector3 }>(), looked = new Set<string>();
  const planOf = (path: Path, from: unknown = recipe) => path.reduce<unknown>((v, k) => (v as Record<PropertyKey, unknown>)[k], from) as { kind: string; name?: string; note?: string; at?: unknown[]; on?: string };
  const named = (path: Path): string => { const p = planOf(path); return `${pathOf(path)} (${p.name ?? p.note ?? p.kind})`; };
  const add = (finding: Omit<Finding, 'level'> & { level?: Finding['level'] }): void => { if (!out.has(finding.check + finding.what)) out.set(finding.check + finding.what, { level: 'error', ...finding }); };
  /** How to write that a piece goes this way, in metres as the whole sees them. */
  const moved = ({ path, object }: Piece, way: THREE.Vector3): string => {
    const { parent } = object, local = parent!.worldToLocal(at(parent!).add(way)).toArray(), now = planOf(path, input).at ?? [0, 0, 0];
    return now.every((v) => typeof v === 'number') ? set([...path, 'at'], local.map((v, k) => v + Number(now[k]))) : `move ${pathOf(path)} by [${local.map(metres).join(', ')}]`;
  };

  /** Says whether it could be built. */
  const measure = (variant: Record<string, unknown>, first: boolean): boolean => {
    const where = first ? '' : `, with ${JSON.stringify(variant)}`, options = def.options.safeParse(variant);
    if (!options.success) { for (const m of against(def.options, variant, ['options'])) add({ ...m, problem: m.problem + where }); return false; }
    let prop;
    try { prop = def.create(options.data as never, 1); } catch (e) {
      if (e instanceof TooLong) throw e;
      if (e instanceof RecipeError) { for (const m of e.mistakes) add({ ...m, problem: m.problem + where }); return false; }
      const [, what = 'recipe', problem = (e as Error).message] = /^((?:parts|looks|values|options|card)[.[]\S*): ([^]*)$/.exec((e as Error).message) ?? [];
      const [, short = problem, fix] = /^([^]*); ((?:use|write) [^;]*)$/.exec(problem) ?? [];
      add({ check: 'file', what, problem: short + where, try: fix ? `${fix} in ${what}` : `correct ${what}` });
      return false;
    }
    prop.root.updateMatrixWorld(true);

    const pieces: Piece[] = [], loose: THREE.Object3D[] = [], glass: Thing[] = [];
    (function walk(n: THREE.Object3D, sign = false): void {
      if (!n.visible || n.userData.footShadow || Math.abs(n.matrixWorld.determinant()) < 1e-9) return; // scaled to nothing
      const path = n.userData.part as Path | undefined, kind = path && planOf(path).kind;
      if (kind && kind !== 'behaviour') {
        const solid = thingOf('', [n]), flat = !solid.faces.length, thing = flat ? linesAnd(n) : solid;
        let lift = 0.0005;
        n.traverse((m) => { const { material } = m as THREE.Mesh; if (material instanceof Surface || material instanceof Ink) lift = Math.max(lift, material.uniforms.uLift!.value as number); });
        if (thing.faces.length) pieces.push({ path: path!, kind, object: n, thing, flat, lift, sign }); else glass.push(thingOf('', [n], { flat: true, clear: true }));
      } else { if ((n as THREE.Mesh).isMesh) loose.push(n); n.children.forEach((c) => walk(c, sign || !!n.userData.sign)); }
    })(prop.root);
    const solids = pieces.filter((p) => !p.flat), made = loose.map((n) => ({ ...thingOf('', [n]), name: 'made' })).filter((t) => t.faces.length), things = [...solids.map((p) => p.thing), ...made], spots = [...(prop.grip ? [prop.grip] : []), ...Object.values(prop.contacts ?? {}).map((c) => c.at)];
    if (!things.length) { if (first) add({ check: 'file', what: 'parts', problem: 'there is nothing to see', try: 'add a part such as {"kind": "box", ...}' }); return true; }
    const print = `${printOf([...pieces.map((p) => p.thing), ...made, ...glass], spots)} ${prop.top}`;
    if (looked.has(print)) return true;
    looked.add(print);
    const box = things.reduce((b, t) => b.union(t.box), new THREE.Box3()), size = box.getSize(new THREE.Vector3()), far = Math.max(size.x, size.y, size.z);

    if (first) {
      const real = size.toArray().map((v) => Math.round(v * 100) / 100), off = real.findIndex((v, k) => Math.abs(v - card.size[k]!) > Math.max(0.02, v * 0.1));
      if (off >= 0) add({ check: 'file', what: 'card.size', problem: `says ${cm(card.size[off]!)} cm ${['wide', 'high', 'deep'][off]}, but it is ${cm(real[off]!)} cm`, amount: cm(Math.abs(real[off]! - card.size[off]!)), unit: 'cm', try: set(['card', 'size'], real.map((v) => Math.max(0.01, v))) });
      if (far > 5 || far < 0.03) add({ level: far > LIMITS.reach ? 'error' : 'warning', check: 'file', what: 'size', problem: `it is ${cm(far)} cm long; Dev is 180 cm tall`, try: 'use metres: 0.13 is 13 cm' });
    } else if (far > LIMITS.reach) add({ check: 'file', what: 'size', problem: `it is ${cm(far)} cm long${where}; Dev is 180 cm tall`, try: 'use metres: 0.13 is 13 cm' });
    if (far > LIMITS.reach) return true;
    if (stands && box.max.y > 0.012) { // what lies wholly in the ground is a floor
      const low = box.min.y;
      if (low < -0.012) add({ level: low < -0.03 ? 'error' : 'warning', check: 'stand', what: 'ground', problem: `it reaches ${cm(-low)} cm below the ground${where}`, amount: cm(-low), unit: 'cm', try: `move the lowest part up by ${metres(-low)}: the ground is y = 0` });
      else if (low > 0.02 && (first || !card.stands.some((s) => s === 'air' || s === 'wall'))) add({ level: first ? 'error' : 'warning', check: 'stand', what: 'ground', problem: `it hangs ${cm(low)} cm above the ground${where}`, amount: cm(low), unit: 'cm', try: `move everything down by ${metres(low)}: the ground is y = 0` });
    }

    const whole: Thing = { name: '', faces: [...things, ...glass].flatMap((t) => t.faces), box };
    for (const p of pieces) {
      const key = pathOf(p.path), known = hidden.get(key), seen = isSeen(p, things, 40, watch) || (!known && isSeen(p, things, 300, watch)); // the long look only once
      if (!known || (seen && !known.seen)) { const [corner] = cornersOf(p.thing, 1); hidden.set(key, { piece: p, seen, way: nearestOn(whole, corner!).sub(corner!) }); }
      if (!p.flat || !seen || planOf(p.path).on !== undefined) continue;
      // A line may be fixed at one end, such as a whisker; a patch lies on something with all its corners.
      let nearest = Infinity, most = new THREE.Vector3();
      for (const corner of cornersOf(p.thing, 24)) { watch(); const way = nearestOn(whole, corner).sub(corner), gap = way.length(); nearest = Math.min(nearest, gap); if (gap > most.length()) most = way; }
      const gap = most.length(), held = p.kind === 'pen' && nearest <= LIES;
      if (gap > LIES) add({ level: held ? 'warning' : 'error', check: 'stand', what: named(p.path), problem: `${held ? 'runs up to' : 'floats'} ${cm(gap)} cm away from the surface${where}`, amount: cm(gap), unit: 'cm', try: moved(p, most) });
    }

    if (!card.stands.includes('air')) {
      // A gap shows by its share of the whole: 2 mm on a cup, 5 mm on a chair.
      const cell = Math.max(0.002, Math.min(0.005, far * 0.011), far / 400), of = clusters(things, cell, watch), largest = Math.max(...things.map((t) => t.box.getSize(new THREE.Vector3()).length())), main = of[things.findIndex((t) => t.box.getSize(new THREE.Vector3()).length() === largest)];
      for (const c of new Set(of)) {
        watch();
        const mine = things.filter((_, k) => of[k] === c), one = solids.find((_, k) => of[k] === c);
        if (c === main || !one || one.sign || (stands && Math.min(...mine.map((t) => t.box.min.y)) < 0.015)) continue;
        const way = wayTo({ name: '', faces: mine.flatMap((t) => t.faces), box: new THREE.Box3() }, things.filter((_, k) => of[k] !== c)), gap = way.length();
        if (gap > cell) add({ check: 'stand', what: named(one.path), problem: `hangs ${cm(gap)} cm away from all other parts${where}`, amount: cm(gap), unit: 'cm', try: moved(one, way) });
      }
    }

    if (prop.grip) { const spot = at(prop.grip), gap = nearestOn(whole, spot).distanceTo(spot); if (gap > 0.03 && !isIn(things, spot)) add({ level: first ? 'error' : 'warning', check: 'reach', what: 'card.grip', problem: `the hand closes ${cm(gap)} cm away from the asset${where}`, amount: cm(gap), unit: 'cm', try: 'put it in the middle of the handle' }); }
    for (const [name, { at: marker, area = [0, 0] }] of Object.entries(prop.contacts ?? {})) {
      watch();
      const spot = at(marker), near = nearestOn(whole, spot), what = `card.contacts.${name}`, ahead = new THREE.Vector3(0, 0, 1).transformDirection(marker.matrixWorld), along = (by: number): THREE.Vector3 => spot.clone().addScaledVector(ahead, by);
      // Anywhere in its area will do, and so will the middle of a bar that a hand closes round.
      const off = near.clone().sub(spot).applyQuaternion(marker.getWorldQuaternion(new THREE.Quaternion()).invert()), gap = Math.hypot(Math.max(0, Math.abs(off.x) - area[0]), Math.max(0, Math.abs(off.y) - area[1]), off.z);
      const bar = gap > TOUCHES && isIn(things, spot) && !isIn(things, along(0.021)) && !isIn(things, along(-0.021));
      if (gap > TOUCHES && !bar) add({ level: first ? 'error' : 'warning', check: 'reach', what, problem: `is ${cm(gap)} cm away from the surface${where}`, amount: cm(gap), unit: 'cm', try: `move it by [${marker.parent!.worldToLocal(at(marker.parent!).add(near).sub(spot)).toArray().map(metres).join(', ')}]` });
      else if (isIn(things, along(0.03))) add({ level: 'warning', check: 'reach', what, problem: `a finger that touches it would come from inside the asset${where}`, try: 'give "faces" the way out of the surface there' });
    }
    if (prop.top !== undefined) {
      const top = prop.top, rest = heightsAt(whole, 0.0013, 0.0017), near = rest.sort((a, b) => Math.abs(a - top) - Math.abs(b - top))[0];
      if (near === undefined || Math.abs(near - top) > 0.012) add({ level: first ? 'error' : 'warning', check: 'stand', what: 'card.tops', problem: `there is no surface ${cm(top)} cm above the ground in the middle${where}`, try: near === undefined ? 'remove card.tops' : `set its height to ${metres(near)}` });
    }
    return true;
  };
  let variants = variantsOf(recipe);
  if (variants.length > LIMITS.variants + 1) { add({ check: 'file', what: 'options', problem: `have ${variants.length - 1} other values to try, more than ${LIMITS.variants}`, try: 'use fewer choices, or fewer options' }); variants = [{}]; }
  for (const [i, variant] of variants.entries()) try { if (!measure(variant, !i) && !i) break; } catch (e) { // what cannot be built as it is will not get better with its options
    if (!(e instanceof TooLong)) throw e;
    add({ check: 'file', what: 'recipe', problem: `takes too long to measure${variants.length > 1 ? `: of ${variants.length} ways to set its options, ${variants.length - i} are left` : ''}`, try: 'use fewer choices, copies, points or sides' });
    break;
  }
  for (const { piece, seen, way } of hidden.values()) if (!seen) {
    const what = named(piece.path), deep = way.length();
    if (piece.flat) add({ check: 'picture', what, problem: `cannot be seen: it lies ${Math.round(deep * 10000) / 10} mm inside another part`, try: moved(piece, way.setLength(deep + 0.0004)) });
    else add({ level: 'warning', check: 'picture', what, problem: 'cannot be seen from any side: it lies inside other parts', try: `move or enlarge ${pathOf(piece.path)}, or remove it` });
  }

  const used = new Set([recipe.values, recipe.looks, recipe.parts, card, ...Object.values(recipe.options).map((o) => o.default)].flatMap((v) => [...formulas(v)].flatMap(([f]) => f.names.map((n) => n.name))));
  for (const name of looksOfMeshes(recipe.parts)) used.add(name);
  for (const name of Object.keys(recipe.options)) if (!used.has(name)) add({ level: 'warning', check: 'file', what: `options.${name}`, problem: 'changes nothing: no formula uses it', try: `use "${name}" in a part, or remove options.${name}` });
  for (const name of Object.keys(recipe.looks)) if (!used.has(name)) add({ level: 'warning', check: 'file', what: `looks.${name}`, problem: 'no part has this look', try: `remove looks.${name}` });
  return [...out.values()].sort((a, b) => a.level.localeCompare(b.level));
}

/** Patches, bands and pen lines, which `thingOf` leaves out. Each piece of a line counts as a thin triangle. */
function linesAnd(root: THREE.Object3D): Thing {
  const flat = thingOf('', [root], { flat: true }), faces: Faces[] = [...flat.faces], p = new THREE.Vector3();
  root.traverseVisible((n) => {
    if (!(n as THREE.LineSegments).isLineSegments) return;
    const from = (n as THREE.LineSegments).geometry.getAttribute('position'), points = new Float32Array(Math.floor(from.count / 2) * 9), box = new THREE.Box3();
    for (let i = 0; i + 1 < from.count; i += 2) [i, i + 1, i + 1].forEach((k, c) => { box.expandByPoint(p.fromBufferAttribute(from, k).applyMatrix4(n.matrixWorld)); p.toArray(points, (i / 2) * 9 + c * 3); });
    if (points.length) faces.push({ points, box });
  });
  return { name: '', faces, box: flat.box };
}
