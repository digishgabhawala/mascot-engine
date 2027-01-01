import * as THREE from 'three';
import { propOf } from '../assets/build.ts';
import { WORDS } from '../assets/formula.ts';
import { RecipeError, type Use } from '../assets/recipe.ts';
import { checkAsset } from '../check/asset.ts';
import type { Finding } from '../check/finding.ts';
import { against, isObject, say, unknown } from '../check/mistakes.ts';
import { checkWays } from '../check/ways.ts';
import { light, place, type Json, type Placed } from './parts.ts';
import { sketchSchema, type Sketch } from './words.ts';

// From a sketch to a recipe that passes the check: whatever can be measured or tried out is done here, so that the model need not know it.

const same = (name: string): string => name.toLowerCase().replace(/[^a-z0-9]/g, '');
/** A name as recipes want it, and no other part has it: `lower_arm` becomes `lowerArm`. */
function nameFor(text: string, taken: ReadonlyMap<string, unknown>): string {
  const words = text.match(/[A-Za-z0-9]+/g) ?? [], plain = words.map((w, i) => (i ? w[0]!.toUpperCase() + w.slice(1) : w)).join('').replace(/^[0-9]+/, '').slice(0, 20), name = !plain || WORDS.includes(plain) || plain in Object.prototype || plain === 'prototype' ? `${plain}Part` : plain;
  let out = name;
  for (let i = 2; taken.has(out); i++) out = `${name}${i}`;
  return out;
}

/** What is wrong with a sketch, in its own words. */
function faultsIn({ parts, held_by }: Sketch): Finding[] {
  const out: Finding[] = [], names = parts.map((p) => p.name), find = (name: string): number => names.findIndex((n) => same(n) === same(name));
  parts.forEach(({ of, shape }, i) => {
    if (!i) { if (shape === 'band' || shape === 'bow') out.push(say('parts[0].shape', `the first part stands on the ground, and a ${shape} cannot`, 'begin with the part that it lies on')); return; }
    const at = find(of);
    if (at < 0) out.push(unknown('earlier part', ['parts', i, 'of'], of, names.slice(0, i)));
    else if (at >= i) out.push(say(`parts[${i}].of`, at === i ? 'it cannot sit on itself' : `"${of}" comes after it, and a part sits on an earlier one`, at === i ? `set parts[${i}].of to ${JSON.stringify(names[i - 1])}` : `move the part "${of}" before parts[${i}]`));
  });
  if (held_by && find(held_by) < 0) out.push(unknown('part', ['held_by'], held_by, names));
  return out;
}

const TOO_LARGE = say('parts', 'the whole is too large to be drawn', 'use metres: 0.13 is 13 cm');
/** What is longer stands on the floor, and has the lines of furniture. */
const LARGE = 0.8;
const up = (v: number): number => Math.round(v * 1000) / 1000;
/** Ways to try: how he would hold it, then where it stands. Those that do not work are left out. */
function waysFor(grip: Placed['grip'] | undefined, side: number, above: number, stands: readonly string[]): Use[] {
  const hand = side > 0.03 ? 'L' as const : 'R' as const, k = hand === 'R' ? 1 : -1, held: Use[] = !grip ? [] : grip.thumb === 'up'
    ? above > 0.45 ? [{ name: 'held up', pose: 'holdMug', reach: { handR: [-0.25, 1.13, 0.2] }, hand: 'R', rotation: [20, 0, 6], camera: { angle: [18, -20], framing: 'all', pitch: 5 } }]
      : [{ name: 'held', pose: 'holdMug', hand: 'R', camera: { angle: [-12, 15], framing: 'waist', pitch: 6, shift: [0.1, 0] } }, { name: 'held', pose: 'hold', hand }]
    : [{ name: 'carried by its handle', pose: 'carry', hand: 'L', camera: { angle: [50, 70], pitch: 8, zoom: 0.92 } }, { name: 'held', pose: 'hold', hand: 'R', rotation: [0, 0, 90 * k] }];
  return [...held, ...(stands.includes('table') ? [{ name: 'on a table' }, { name: 'on a table', camera: { angle: 0, framing: 'waist', pitch: 14, zoom: 0.8, shift: [-0.22, 0.04] } } satisfies Use] : stands.includes('floor') ? [{ name: 'beside him' }] : [])];
}

/** The recipe, and what its check still says. Throws a `RecipeError` that lists what is wrong with the sketch. `tryWays`: look for ways to use it, which takes most of the time. */
export function makeAsset(input: unknown, tryWays = true): { recipe: Json; findings: Finding[] } {
  const refuse = (mistakes: Finding[]): void => { if (mistakes.length) throw new RecipeError('sketch', mistakes); };
  refuse(isObject(input) ? against(sketchSchema, input) : [say('sketch', 'the file must hold one object', 'start with {"what": "...", "parts": [...]}')]);
  const sketch = sketchSchema.parse(input);
  refuse(faultsIn(sketch));

  let lift = 0, size = [0.1, 0.1, 0.1], ways: Use[] = [], lowest = '';
  const write = (lit: boolean): { recipe: Json; placed: Placed[]; held: Placed | undefined } => {
    const all = new Map<string, Placed>(), named = (text: string): Placed | undefined => [...all.values()].find((p) => same(p.part.name) === same(text));
    for (const part of sketch.parts) { const name = nameFor(part.name, all), made = place(part, all.size ? named(part.of) : undefined, name, Math.max(0, ...sketch.parts.filter((p) => same(p.of) === same(part.name)).map((p) => p.width))); all.set(name, made); }
    const placed = [...all.values()], [first] = placed as [Placed], far = Math.max(...size), held = sketch.held_by ? named(sketch.held_by) : undefined;
    // A long pole under a canopy is held near its lower end, or his head would be in the cloth.
    if (held && held.size[1] > 0.45 && placed.some((p) => p.shape === 'canopy')) held.grip.at = [0, up(held.middle[1] - held.size[1] / 2 + 0.1), 0];
    const outline = far > LARGE && !held ? 0.0158 : far > 0.12 ? 0.0115 : 0.008;
    if (lit) light(placed);
    first.group.at = [0, up(lift), 0];
    const looks = Object.fromEntries(placed.flatMap(({ name, shape, size: [w, h], body, part: { color: tone, of } }): [string, Json][] => {
      const own = shape === 'band' ? { tone, region: `${same(of)} ${tone}`, outline: 0.006 } : Math.min(w, h) < 0.05 ? { tone, outline: 0.0085, edge: 0.005, fold: 0.005, inside: 0.25 } : { tone };
      return [[name, own], ...(shape === 'canopy' ? [[`${name}Lining`, { tone, shadowAt: 0.9 }] as [string, Json]] : []), ...(shape === 'bow' && body.parts.some((p) => p.look === `${name}Knot`) ? [[`${name}Knot`, own] as [string, Json]] : [])];
    }));
    // What is held by a thin foot would not stand by itself.
    const foot = all.get(lowest) ?? first, base = Math.min(foot.size[0], foot.size[2]), wobbly = held && base < 0.2 * size[1]!, stands = [...(wobbly ? [] : [far > LARGE ? 'floor' : 'table']), ...(held ? ['hand'] : [])], [w, , d] = foot.size, edge = (v: number): number => up(v * 0.5 + 0.012);
    const recipe: Json = {
      card: {
        what: sketch.what, when: sketch.when, words: sketch.words, size, front: 'the side towards the viewer', stands,
        ...(held ? { grip: { in: held.name, at: held.grip.at.map(up), thumb: held.grip.thumb, fingers: held.grip.thumb === 'up' ? 'front' : 'down' } } : {}), ways,
      },
      lines: { outline, edge: outline / 2, fold: outline / 2 }, looks,
      parts: [first.group, { kind: 'shadow', shape: foot.shape === 'box' ? { rect: [edge(w) * 2, edge(d) * 2], round: 0.02 } : { ellipse: [edge(w), edge(d)] } }],
    };
    return { recipe: structuredClone(recipe), placed, held };
  };

  // Once to measure it, then with its size and its place on the ground.
  const plain = write(false).recipe;
  let root: THREE.Object3D;
  try { ({ root } = propOf('sketch', plain).create({} as never, 1)); } catch (e) { // all that is left to go wrong is its size
    if (e instanceof RecipeError) return refuse(e.mistakes.map((m) => ({ ...m, what: inSketch(m.what, plain) }))) as never;
    if (/too large|triangles/.test((e as Error).message)) return refuse([TOO_LARGE]) as never;
    throw e;
  }
  const box = new THREE.Box3();
  root.updateMatrixWorld(true);
  // What it stands on need not be its first part: an umbrella may begin with its cloth.
  root.traverse((n) => { if (!(n as THREE.Mesh).isMesh || n.userData.footShadow) return; const own = new THREE.Box3().setFromObject(n, true); if (own.min.y < box.min.y - 1e-4 && Array.isArray(n.userData.part)) lowest = ownerOf(n.userData.part.join('.'), plain) ?? ''; box.union(own); });
  lift = 0.005 - box.min.y;
  size = box.getSize(new THREE.Vector3()).toArray().map(up);
  const { recipe, held } = write(true);
  let findings = checkAsset('sketch', recipe);
  for (let i = 0; i < 3 && trim(recipe, findings); i++) findings = checkAsset('sketch', recipe);
  if (tryWays && !findings.some((f) => f.level === 'error')) {
    const { card } = recipe as { card: { stands: string[]; ways: Use[] } }, spot = new THREE.Vector3(...(held?.grip.at ?? [0, 0, 0]));
    if (held) { const prop = propOf('sketch', recipe).create({} as never, 1); prop.root.updateMatrixWorld(true); prop.grip!.getWorldPosition(spot); }
    for (const way of waysFor(held?.grip, spot.x, size[1]! - spot.y, card.stands)) if (!ways.some((w) => w.name === way.name) && !checkWays('sketch', { ...recipe, card: { ...card, ways: [way] } }).some((f) => f.level === 'error')) ways.push(way);
    card.ways = ways;
  }
  return { recipe, findings: findings.map((f) => (/too long to measure/.test(f.problem) ? { ...f, ...TOO_LARGE } : { ...f, what: inSketch(f.what, recipe) })) };
}

/** Takes away what the program added and nobody can see, such as a light patch, a seam, a lining or a knot. Says whether there was any. */
function trim(recipe: Json, findings: readonly Finding[]): boolean {
  const bad = new Set<unknown>();
  for (const { what, check } of findings) { const node = nodesOn(what, recipe).at(-1); if (node && (node.kind === 'patch' || node.kind === 'pen' || (check === 'picture' && node.look && !node.name))) bad.add(node); }
  (function walk(at: Json): void { if (Array.isArray(at.parts)) { at.parts = at.parts.filter((p) => !bad.has(p)); (at.parts as Json[]).forEach(walk); } })(recipe);
  const left = JSON.stringify(recipe.parts);
  for (const look of Object.keys(recipe.looks as Json)) if (!left.includes(`"look":"${look}"`)) delete (recipe.looks as Json)[look];
  return bad.size > 0;
}

/** The parts on the way to what a finding names, `parts[0].parts[3] (plate)`. */
function nodesOn(what: string, recipe: Json): Json[] {
  const out: Json[] = [];
  let at: unknown = recipe;
  for (const [, key] of what.matchAll(/(parts|\d+)(?=[.[\]]|\s|$)/g)) { at = (at as Json | undefined)?.[key!]; if (isObject(at)) out.push(at); }
  return out;
}

/** `lens` for `parts[0].parts[3].parts[0] (plate)`. */
const ownerOf = (what: string, recipe: Json): string | undefined => nodesOn(what, recipe).findLast((n) => n.kind === 'group' && n.name)?.name as string | undefined;
/** Whoever wrote the sketch knows only its own names. */
function inSketch(what: string, recipe: Json): string {
  const name = ownerOf(what, recipe);
  return name ? `part "${name}"` : what;
}
