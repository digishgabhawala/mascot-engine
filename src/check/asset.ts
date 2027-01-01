import * as THREE from 'three';
import { propOf } from '../assets/build.ts';
import { formulas } from '../assets/formula.ts';
import { RecipeError, type Recipe } from '../assets/recipe.ts';
import { pathOf, set, type Finding } from './finding.ts';
import { heightsAt, nearestOn, thingOf, type Faces, type Thing } from './solid.ts';

// What is wrong with an asset that its file alone does not show: it is built, once as it is and once for every choice, and measured.

type Path = PropertyKey[];
interface Piece { path: Path; object: THREE.Object3D; thing: Thing; flat: boolean }

const cm = (v: number): number => Math.round(v * 1000) / 10;
const metres = (v: number): number => Math.round(v * 1000) / 1000 + 0;
const at = (o: THREE.Object3D): THREE.Vector3 => o.getWorldPosition(new THREE.Vector3());

/** As it is, and with each option set to its other values, one at a time. */
const variantsOf = ({ options }: Recipe): Record<string, unknown>[] => [{}, ...Object.entries(options).flatMap(([name, o]) =>
  (o.type === 'choice' ? o.of : o.type === 'yes/no' ? [true, false] : o.type === 'number' ? [o.min, o.max].filter((v) => v !== undefined) : []).filter((v) => v !== o.default).map((v) => ({ [name]: v })))];

/** Does a ray meet any of them? */
function hits(from: THREE.Vector3, way: THREE.Vector3, things: readonly Thing[]): boolean {
  const ray = new THREE.Ray(from, way), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), spot = new THREE.Vector3();
  return things.some(({ faces }) => faces.some(({ points, box }) => {
    if (!box.containsPoint(from) && !ray.intersectBox(box, spot)) return false;
    for (let i = 0; i < points.length; i += 9) if (ray.intersectTriangle(a.fromArray(points, i), b.fromArray(points, i + 3), c.fromArray(points, i + 6), false, spot)) return true;
    return false;
  }));
}

/** From where a picture is taken: all round, a little from below to high above. */
const VIEWS = [-4, 14, 50, 88].flatMap((pitch) => Array.from({ length: pitch > 60 ? 1 : 8 }, (_, i) => new THREE.Vector3().setFromSphericalCoords(1, ((90 - pitch) * Math.PI) / 180, (i * Math.PI) / 4)));
/** Is any of `count` spots on it, spread over all its faces, open to the eye? */
function isSeen({ thing, flat }: Piece, solids: readonly Thing[], count: number): boolean {
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), all = thing.faces.reduce((n, f) => n + f.points.length / 9, 0);
  for (let k = 0; k < Math.min(count, all); k++) {
    let i = Math.floor(((k * 0.6180339887) % 1) * all), f = 0;
    while (i >= thing.faces[f]!.points.length / 9) i -= thing.faces[f++]!.points.length / 9;
    const { points } = thing.faces[f]!;
    a.fromArray(points, i * 9); b.fromArray(points, i * 9 + 3); c.fromArray(points, i * 9 + 6);
    const middle = a.clone().add(b).add(c).divideScalar(3), out = b.sub(a).cross(c.sub(a)).normalize();
    for (const way of [...(out.y > -0.2 && out.lengthSq() ? [out] : []), ...VIEWS]) if ((flat || way === out || way.dot(out) > 0.05) && !hits(middle.clone().addScaledVector(way, flat ? 0.0015 : 0.0005), way, solids)) return true;
  }
  return !all;
}

/** Is a point inside any of them? An odd number of faces then lies above it. */
const isIn = (things: readonly Thing[], p: THREE.Vector3): boolean => things.some(({ name, faces }) => faces.some((f) => f.box.containsPoint(p) && heightsAt({ name, faces: [f], box: f.box }, p.x + 1.3e-5, p.z + 1.7e-5).filter((y) => y > p.y).length % 2 === 1));

/** Which pieces hang together: their faces are marked in a grid of small cubes, and pieces in the same or the next cube touch. Gives each piece the number of its cluster. */
function clusters(things: readonly Thing[], cell: number): number[] {
  const own = things.map((_, i) => i), top = (i: number): number => { while (own[i] !== i) i = own[i] = own[own[i]!]!; return i; };
  const cubes = new Map<number, number>(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), key = (x: number, y: number, z: number): number => (x + 4096) * 67108864 + (y + 4096) * 8192 + z + 4096;
  things.forEach(({ faces }, i) => { for (const { points } of faces) for (let t = 0; t < points.length; t += 9) {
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
  } });
  for (const [k, i] of cubes) for (const dx of [0, 1]) for (const dy of [-1, 0, 1]) for (const dz of [-1, 0, 1]) { const j = cubes.get(k + dx * 67108864 + dy * 8192 + dz); if (j !== undefined) own[top(j)] = top(i); }
  return own.map((_, i) => top(i));
}

/** The shortest way from a thing to others, measured from some of its corners. */
function wayTo(thing: Thing, others: readonly Thing[]): THREE.Vector3 {
  let best = new THREE.Vector3(9, 0, 0);
  const p = new THREE.Vector3(), all = thing.faces.reduce((n, f) => n + f.points.length / 3, 0), step = 3 * Math.max(1, Math.floor(all / 150)), rest: Thing = { name: '', faces: others.flatMap((o) => o.faces), box: new THREE.Box3() };
  for (const { points } of thing.faces) for (let i = 0; i < points.length; i += step) { const way = nearestOn(rest, p.fromArray(points, i)).sub(p); if (way.length() < best.length()) best = way; }
  return best;
}

/** Reads, builds and measures a recipe. Empty when nothing is wrong. */
export function checkAsset(id: string, input: unknown): Finding[] {
  let def;
  try { def = propOf(id, input); } catch (e) { if (e instanceof RecipeError) return e.mistakes; throw e; }
  const recipe = def.recipe!, { card } = recipe, stands = card.stands.some((s) => s === 'floor' || s === 'table'), out = new Map<string, Finding>(), hidden = new Map<string, { path: Path; seen: boolean }>();
  const named = (path: Path): string => { const p = path.reduce<unknown>((v, k) => (v as Record<PropertyKey, unknown>)[k], recipe) as { kind: string; name?: string; note?: string }; return `${pathOf(path)} (${p.name ?? p.note ?? p.kind})`; };
  const add = (finding: Omit<Finding, 'level'> & { level?: Finding['level'] }): void => { if (!out.has(finding.check + finding.what)) out.set(finding.check + finding.what, { level: 'error', ...finding }); };

  for (const [i, variant] of variantsOf(recipe).entries()) {
    const where = i ? `, with ${JSON.stringify(variant)}` : '';
    let prop;
    try { prop = def.create(def.options.parse(variant) as never, 1); } catch (e) { const [, what, problem] = /^(parts\S*): ([^]*)$/.exec((e as Error).message) ?? [, 'recipe', (e as Error).message]; add({ check: 'file', what: what!, problem: problem! + where, try: `correct ${what}` }); continue; }
    prop.root.updateMatrixWorld(true);

    const pieces: Piece[] = [], loose: THREE.Object3D[] = [];
    (function walk(n: THREE.Object3D): void {
      if (!n.visible || n.userData.footShadow || Math.abs(n.matrixWorld.determinant()) < 1e-9) return; // scaled to nothing
      const path = n.userData.part as Path | undefined, kind = path && (path.reduce<unknown>((v, k) => (v as Record<PropertyKey, unknown>)[k], recipe) as { kind: string }).kind;
      if (kind && kind !== 'behaviour') {
        const solid = thingOf('', [n]), flat = !solid.faces.length;
        pieces.push({ path: path!, object: n, thing: flat ? linesAnd(n) : solid, flat });
      } else { if ((n as THREE.Mesh).isMesh) loose.push(n); n.children.forEach(walk); }
    })(prop.root);
    const solids = pieces.filter((p) => !p.flat && p.thing.faces.length), made = loose.map((n) => ({ ...thingOf('', [n]), name: 'made' })).filter((t) => t.faces.length), things = [...solids.map((p) => p.thing), ...made];
    if (!things.length) { if (!i) add({ check: 'file', what: 'parts', problem: 'there is nothing to see', try: 'add a part such as {"kind": "box", ...}' }); continue; }
    const box = things.reduce((b, t) => b.union(t.box), new THREE.Box3()), size = box.getSize(new THREE.Vector3()), far = Math.max(size.x, size.y, size.z);

    if (!i) {
      const real = size.toArray().map((v) => Math.round(v * 100) / 100), off = real.findIndex((v, k) => Math.abs(v - card.size[k]!) > Math.max(0.02, v * 0.1));
      if (off >= 0) add({ check: 'file', what: 'card.size', problem: `says ${cm(card.size[off]!)} cm ${['wide', 'high', 'deep'][off]}, but it is ${cm(real[off]!)} cm`, amount: cm(Math.abs(real[off]! - card.size[off]!)), unit: 'cm', try: set(['card', 'size'], real.map((v) => Math.max(0.01, v))) });
      if (far > 5 || far < 0.03) add({ level: 'warning', check: 'file', what: 'size', problem: `it is ${cm(far)} cm long; Dev is 180 cm tall`, try: 'use metres: 0.13 is 13 cm' });
    }
    if (stands && box.max.y > 0.012) { // what lies wholly in the ground is a floor
      const low = box.min.y;
      if (low < -0.012) add({ level: low < -0.03 ? 'error' : 'warning', check: 'stand', what: 'ground', problem: `it reaches ${cm(-low)} cm below the ground${where}`, amount: cm(-low), unit: 'cm', try: `move the lowest part up by ${metres(-low)}: the ground is y = 0` });
      else if (low > 0.02 && !(i && card.stands.includes('air'))) add({ level: i ? 'warning' : 'error', check: 'stand', what: 'ground', problem: `it hangs ${cm(low)} cm above the ground${where}`, amount: cm(low), unit: 'cm', try: `move everything down by ${metres(low)}: the ground is y = 0` });
    }

    for (const p of pieces) {
      const key = pathOf(p.path), known = hidden.get(key);
      if (known?.seen) continue;
      const seen = isSeen(p, things, 40) || isSeen(p, things, 300);
      hidden.set(key, { path: p.path, seen });
    }

    if (!card.stands.includes('air')) {
      const of = clusters(things, Math.max(0.005, far / 200)), largest = Math.max(...things.map((t) => t.box.getSize(new THREE.Vector3()).length())), main = of[things.findIndex((t) => t.box.getSize(new THREE.Vector3()).length() === largest)];
      for (const c of new Set(of)) {
        const mine = things.filter((_, k) => of[k] === c), first = solids.find((_, k) => of[k] === c);
        if (c === main || !first || (stands && Math.min(...mine.map((t) => t.box.min.y)) < 0.015)) continue;
        const way = wayTo({ name: '', faces: mine.flatMap((t) => t.faces), box: new THREE.Box3() }, things.filter((_, k) => of[k] !== c)), gap = way.length();
        if (gap < 0.008) continue;
        const { parent } = first.object, local = parent!.worldToLocal(at(parent!).add(way)), plan = first.path.reduce<unknown>((v, k) => (v as Record<PropertyKey, unknown>)[k], input) as { at?: unknown[] }, now = plan.at ?? [0, 0, 0];
        add({ check: 'stand', what: named(first.path), problem: `hangs ${cm(gap)} cm away from all other parts${where}`, amount: cm(gap), unit: 'cm', try: now.every((v) => typeof v === 'number') ? set([...first.path, 'at'], local.toArray().map((v, k) => v + Number(now[k]))) : `move ${pathOf(first.path)} by [${local.toArray().map(metres).join(', ')}]` });
      }
    }

    const whole: Thing = { name: '', faces: things.flatMap((t) => t.faces), box };
    if (prop.grip) { const spot = at(prop.grip), gap = nearestOn(whole, spot).distanceTo(spot); if (gap > 0.03 && !isIn(things, spot)) add({ level: i ? 'warning' : 'error', check: 'reach', what: 'card.grip', problem: `the hand closes ${cm(gap)} cm away from the asset${where}`, amount: cm(gap), unit: 'cm', try: 'put it in the middle of the handle' }); }
    for (const [name, { at: marker }] of Object.entries(prop.contacts ?? {})) {
      const spot = at(marker), near = nearestOn(whole, spot), gap = near.distanceTo(spot), what = `card.contacts.${name}`, out = new THREE.Vector3(0, 0, 1).transformDirection(marker.matrixWorld);
      if (gap > 0.022) add({ level: gap > 0.03 && !i ? 'error' : 'warning', check: 'reach', what, problem: `is ${cm(gap)} cm away from the surface${where}`, amount: cm(gap), unit: 'cm', try: `move it by [${marker.parent!.worldToLocal(at(marker.parent!).add(near).sub(spot)).toArray().map(metres).join(', ')}]` });
      else if (isIn(things, spot.addScaledVector(out, 0.03))) add({ level: 'warning', check: 'reach', what, problem: `a finger that touches it would come from inside the asset${where}`, try: 'give "faces" the way out of the surface there' });
    }
    if (prop.top !== undefined) {
      const top = prop.top, rest = heightsAt(whole, 0.0013, 0.0017), near = rest.sort((a, b) => Math.abs(a - top) - Math.abs(b - top))[0];
      if (near === undefined || Math.abs(near - top) > 0.012) add({ level: i ? 'warning' : 'error', check: 'stand', what: 'card.tops', problem: `there is no surface ${cm(top)} cm above the ground in the middle${where}`, try: near === undefined ? 'remove card.tops' : `set its height to ${metres(near)}` });
    }
  }
  for (const { path, seen } of hidden.values()) if (!seen) add({ level: 'warning', check: 'picture', what: named(path), problem: 'cannot be seen from any side: it lies inside other parts', try: `move or enlarge ${pathOf(path)}, or remove it` });

  const used = new Set([recipe.values, recipe.looks, recipe.parts, card, ...Object.values(recipe.options).map((o) => o.default)].flatMap((v) => [...formulas(v)].flatMap(([f]) => f.names.map((n) => n.name))));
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
