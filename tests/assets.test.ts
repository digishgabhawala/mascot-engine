import { readFileSync, readdirSync } from 'node:fs';
import * as THREE from 'three';
import type { z } from 'zod';
import { describe, expect, test } from 'vitest';
import { Formula } from '../src/assets/formula.ts';
import { LIMITS, recipeSchema } from '../src/assets/recipe.ts';
import { checkAsset } from '../src/check/asset.ts';
import { HAND_SHAPES } from '../src/engine/types.ts';
import { fingerprint } from './made.ts';
import { box, create, found, mistakes, recipe, type Json } from './recipes.ts';

describe('formulas', () => {
  const gives = (text: string, scope: Json = {}): unknown => new Formula(text, 'anything').solve(Object.assign(Object.create(null) as Json, scope));
  test('arithmetic, questions, angles in degrees and colours', () => {
    expect(gives('1 + 2 * 3 - 4 / 2')).toBe(5);
    expect(gives('-(w - 0.1) * 2', { w: 0.6 })).toBe(-1);
    expect(gives('w > 1 and not (w == 3) ? 1 : 0', { w: 2 })).toBe(1);
    expect(gives('sin(90) + max(1, min(5, 3))')).toBe(4);
    expect(gives('mix(#000000, #ffffff, 0.5)')).toBe('#808080');
    expect(gives('kind == wood ? oak : slate', { kind: 'wood', wood: 'birch' })).toBe('oak');
  });
  test('nothing of the language around it can be reached', () => {
    for (const text of ['constructor(1)', 'a.b', 'a[0]', 'toString()', '`x`', 'x = 1', 'x => x', '"a"', '1;2']) expect(() => gives(text), text).toThrow();
    expect(gives('constructor')).toBe('constructor'); // an unknown name is only a word
    expect(() => new Formula('1 +'.repeat(100), 'number')).toThrow(/longer than/);
  });
});

describe('a recipe with mistakes', () => {
  test('the good one has none', () => expect(mistakes(recipe())).toEqual([]));
  test('every mistake is listed, with its place and what to write instead', () => {
    const all = mistakes({ ...recipe({ options: { wide: { type: 'number', default: 5, max: 1 }, kind: { type: 'choice', of: ['a', 'b'], default: 'c' } } }), parts: [{ ...box, look: 'wod', rond: 1 }, { kind: 'bal', look: 'wood', radius: 1 }] });
    expect(all.join('\n')).toMatch(/parts\[0\]\.rond: .*rename parts\[0\]\.rond to "round"/);
    expect(all.join('\n')).toMatch(/parts\[1\]\.kind: there is no choice "bal".*set parts\[1\]\.kind to "ball"/);
    const names = mistakes(recipe({ options: { wide: { type: 'number', default: 5, max: 1 }, kind: { type: 'choice', of: ['a', 'b'], default: 'c' } }, parts: [{ ...box, look: 'wod', size: ['wibe', 0.1, 0.2] }, { kind: 'behaviour', do: 'steem' }] }));
    expect(names).toHaveLength(5);
    expect(names.join('\n')).toMatch(/options\.wide\.default: .*set options\.wide\.default to 1/);
    expect(names.join('\n')).toMatch(/parts\[0\]\.look: there is no look "wod".*set parts\[0\]\.look to "wood"/);
    expect(names.join('\n')).toMatch(/parts\[0\]\.size\[0\]: .*"wibe".*"wide"/);
    expect(names.join('\n')).toMatch(/parts\[1\]\.do: .*"steam"/);
  });
  test('a moving option may not change a size', () => {
    const options = { tall: { type: 'number', default: 0.1, moving: true } };
    expect(mistakes(recipe({ options, parts: [{ ...box, size: [0.2, 'tall', 0.2] }] })).join()).toMatch(/parts\[0\]\.size\[1\]: .*can change while the scene moves/);
    expect(mistakes(recipe({ options, parts: [{ ...box, at: [0, 'tall / 2', 0] }] }))).toEqual([]);
  });
  test('no file can keep the page busy', () => {
    const nest = (deep: number): Json => ({ kind: 'group', repeat: { i: 60 }, parts: deep ? [nest(deep - 1)] : [{ ...box, if: false }] }), pairs = Object.fromEntries('abcdefgh'.split('').map((n) => [n, 64]));
    const start = performance.now();
    for (const [parts, why] of [
      [[nest(5)], /more than 20000 copies/], [[{ ...box, repeat: pairs }], /copies, more than 200/], [[{ ...box, repeat: { i: 1e6 } }], /whole number up to 64/], [[{ ...box, at: [1e5, 0, 0] }], /too far/],
      [Array.from({ length: 150 }, () => ({ ...box, repeat: { i: 64 } })), /more than (1500 pieces|230000 triangles)/],
      [[{ kind: 'pen', look: 'wood', repeat: { i: 64 }, points: [{ repeat: { k: 64 }, point: ['k % 2 * 5', 0, 0] }] }], /metres of pen lines/],
      [[{ kind: 'plate', look: 'wood', thick: 0.1, shape: { polygon: Array.from({ length: 50 }, () => ({ arc: [0, 0, 1, 0, 300], steps: 200 })) } }], /points, more than 2000/],
    ] as [Json[], RegExp][]) expect(() => create(recipe({ parts })), String(why)).toThrow(why);
    expect(performance.now() - start).toBeLessThan(4000);
    expect(LIMITS.deep).toBeLessThan(20);
    expect(mistakes(recipe({ parts: [nest(12)] })).join()).toMatch(/deep in each other/);
  });
});

describe('building', () => {
  test('a moved part looks as if it was built that way, and can go back', () => {
    const input = recipe({ options: { open: { type: 'number', default: 0, moving: true } }, parts: [box, { kind: 'group', turn: ['open * 90', 0, 0], parts: [{ ...box, if: 'open < 0.9' }] }] });
    const prop = create(input), first = fingerprint(prop.root);
    for (const open of [0.5, 1]) { prop.change!({ open }); expect(fingerprint(prop.root)).toBe(fingerprint(create(input, { open }).root)); }
    prop.change!({ open: 0 });
    expect(fingerprint(prop.root)).toBe(first);
  });
  test('grip, contacts and top stand where the card says, on the group they belong to', () => {
    const own = { grip: [{ if: false, at: [1, 1, 1], thumb: 'up', fingers: 'front' }, { in: 'lid', at: [0, 0.1, 0], thumb: 'left', fingers: 'down' }], tops: [{ height: 0.1, size: [0.2, 0.2] }], contacts: { side: { at: [0.1, 0.05, 0], faces: 'right', area: [0.02, 0.02] } } };
    const { root, grip, contacts, top } = create(recipe({ card: own, parts: [box, { kind: 'group', name: 'lid', at: [0, 0.1, 0], parts: [box] }] }));
    root.updateMatrixWorld(true);
    expect(grip!.getWorldPosition(root.position.clone()).toArray()).toEqual([0, 0.2, 0]);
    expect(contacts!.side!.area).toEqual([0.02, 0.02]);
    expect(top).toBe(0.1);
  });
  test('a lathe whose profile knows how far round it is', () => {
    const turned = (profile: unknown, more: Json = {}): Json => recipe({ parts: [{ kind: 'lathe', look: 'wood', sides: 32, profile, ...more }] });
    const made = (input: Json): THREE.BufferGeometry => { let g: THREE.BufferGeometry | undefined; create(input).root.traverse((n) => { g ??= (n as THREE.Mesh).geometry; }); return g!; };
    const spots = (g: THREE.BufferGeometry, name: string): THREE.Vector3[] => { const a = g.getAttribute(name); return Array.from({ length: a.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(a, i)); };
    // Where the angle changes nothing it is the same body as without.
    const plain = made(turned([[0, 0], [0.1, 0], [0.1, 0.1], [0, 0.1]])), same = made(turned([[0, 0], ['0.1 + 0 * around', 0], [0.1, 0.1], [0, 0.1]]));
    expect(same.index!.array).toEqual(plain.index!.array);
    spots(same, 'position').forEach((p, i) => expect(p.distanceTo(spots(plain, 'position')[i]!)).toBeLessThan(1e-7));
    // A crown with four points: the first looks to the front, the next to the right.
    const crown = made(turned([[0, 0], [0.1, 0], [0.1, '0.1 - 0.04 * abs(sin(around * 2))'], [0, 0.05]])), at = spots(crown, 'position'), out = spots(crown, 'normal');
    const high = (x: number, z: number): number => Math.max(...at.filter((p) => Math.hypot(p.x - x, p.z - z) < 1e-6).map((p) => p.y));
    expect([high(0, 0.1), high(0.1, 0), high(0.1 * Math.SQRT1_2, 0.1 * Math.SQRT1_2)].map((y) => Math.round(y * 1000))).toEqual([100, 100, 60]);
    // No seam where the end meets the beginning, and every side looks outwards.
    for (let j = 0; j < 4; j++) expect(out[j]!.distanceTo(out[32 * 4 + j]!)).toBeLessThan(1e-6);
    out.forEach((n, i) => { expect(n.length()).toBeCloseTo(1, 5); if (at[i]!.y === 0 && Math.hypot(at[i]!.x, at[i]!.z) > 0.05) expect(n.x * at[i]!.x + n.z * at[i]!.z).toBeGreaterThan(0); });
    // Only a lathe knows the word, and each side needs the same points.
    expect(mistakes(recipe({ parts: [{ ...box, size: ['0.2 + around', 0.1, 0.2] }] })).join()).toMatch(/"around"/);
    expect(found(turned([[0, 0], { repeat: { i: 3 }, if: 'i < 2 or around < 90', point: [0.1, 'i * 0.05'] }, [0, 0.1]]))).toMatch(/parts\[0\]: .*as many points.*all round/);
  });
});

describe('measuring an asset', () => {
  const ball = { kind: 'ball', look: 'wood', radius: 0.03 };
  test('the good one is fine', () => expect(found(recipe())).toBe(''));
  test('a part that hangs in the air, and how to bring it back', () => expect(found(recipe({ card: { size: [0.2, 0.33, 0.2] }, parts: [box, { ...ball, at: [0, 0.3, 0] }] }))).toMatch(/error stand parts\[1\] \(ball\): hangs 17 cm away .*set parts\[1\]\.at to \[0, 0\.13, 0\]/));
  test('marks for sound or light may hang there', () => expect(found(recipe({ card: { size: [0.2, 0.33, 0.2] }, parts: [box, { kind: 'group', sign: true, parts: [{ ...ball, at: [0, 0.3, 0] }] }] }))).toBe(''));
  test('only with one of its options', () => expect(found(recipe({ options: { up: { type: 'yes/no', default: false } }, parts: [box, { ...ball, at: [0, 'up ? 0.3 : 0.1', 0] }], card: { size: [0.2, 0.13, 0.2] } }))).toMatch(/hangs 17 cm .*with \{"up":true\}/));
  test('sunk below the ground, or above it', () => {
    expect(found(recipe({ parts: [{ ...box, at: [0, 0, 0] }] }))).toMatch(/error stand ground: it reaches 5 cm below/);
    expect(found(recipe({ parts: [{ ...box, at: [0, 0.15, 0] }] }))).toMatch(/error stand ground: it hangs 10 cm above/);
  });
  test('another size than the card says', () => expect(found(recipe({ card: { size: [0.2, 0.3, 0.2] } }))).toMatch(/card\.size: says 30 cm high, but it is 10 cm -> set card\.size to \[0\.2, 0\.1, 0\.2\]/));
  test('a part inside another', () => expect(found(recipe({ parts: [box, { ...ball, at: [0, 0.05, 0] }] }))).toMatch(/warning picture parts\[1\] \(ball\): cannot be seen/));
  test('what stands in glass is seen, and the glass belongs to the whole', () => {
    // Glass is a solid with a layer whose points run the other way round: only its far side is drawn.
    const jar = (profile: unknown[]): Json => recipe({ card: { size: [0.2, 0.2, 0.2] }, looks: { wood: { tone: 'oak' }, glass: { tone: 'pale', layer: 1 } }, parts: [{ kind: 'lathe', look: 'glass', profile }, { ...ball, at: [0, 0.03, 0] }] }), up = [[0, 0], [0.1, 0], [0.1, 0.2], [0, 0.2]];
    expect(found(jar([...up].reverse()))).toBe('');
    expect(found(jar(up))).toMatch(/warning picture parts\[1\] \(ball\): cannot be seen/);
  });
  test('a light patch that lies inside its part', () => {
    const patch = { kind: 'patch', look: 'wood', lit: 0.4, shape: { circle: 0.02 } };
    expect(found(recipe({ parts: [box, { ...patch, at: [0, 0.05, 0.08] }] }))).toMatch(/error picture parts\[1\] \(patch\): cannot be seen: it lies 20 mm inside .*set parts\[1\]\.at to \[0, 0\.05, 0\.1\]/);
    expect(found(recipe({ parts: [box, { ...patch, at: [0, 0.05, 0.1004] }] }))).toBe('');
  });
  test('grip and contacts away from the surface', () => expect(found(recipe({ card: { grip: { at: [0, 0.3, 0], thumb: 'up', fingers: 'front' }, contacts: { side: { at: [0.2, 0.05, 0], faces: 'right' } } } }))).toMatch(/error reach card\.grip.*\n.*error reach card\.contacts\.side: is 10 cm away .*\[-0\.1, 0, 0\]/));
  test('a top where nothing is', () => expect(found(recipe({ card: { tops: [{ height: 0.2, size: [0.2, 0.2] }] } }))).toMatch(/card\.tops: there is no surface 20 cm/));
  test('options and looks that do nothing', () => expect(found(recipe({ options: { idle: { type: 'yes/no', default: true } }, looks: { wood: { tone: 'oak' }, other: { tone: 'red' } } }))).toMatch(/options\.idle: changes nothing[^]*looks\.other/));
});

describe('the guide', () => {
  const text = readFileSync('docs/ASSETS.md', 'utf8'), examples = [...text.matchAll(/```json\n([^]*?)```/g)].map(([, json]) => JSON.parse(json!) as Json);
  test('is short, and its two examples have no faults', () => {
    expect(text.split(/\s+/).length).toBeLessThan(1300);
    expect(examples).toHaveLength(2);
    for (const example of examples) expect(found(example)).toBe('');
  });
  test('names everything one can write, here or on the page with the rare things', () => {
    const both = text + readFileSync('docs/ASSETS-MORE.md', 'utf8'), names = (v: z.ZodType): string[] => { const { shape, innerType, element, options, getter } = v.def as unknown as { shape?: Record<string, z.ZodType>; innerType?: z.ZodType; element?: z.ZodType; options?: z.ZodType[]; getter?: () => z.ZodType }; return shape ? Object.keys(shape) : [innerType, element, getter?.(), ...(options ?? [])].flatMap((w) => (w ? names(w) : [])); };
    const { card, looks } = recipeSchema.shape, kinds = ['lathe', 'mesh', 'box', 'plate', 'tube', 'ball', 'disc', 'ring', 'pen', 'patch', 'band', 'print', 'shadow', 'behaviour', 'group'];
    for (const word of [...kinds, ...HAND_SHAPES, ...names(card.shape.ways), ...Object.keys(card.shape), ...names((looks.def.innerType.def as unknown as { valueType: z.ZodType }).valueType)]) expect(both, word).toMatch(new RegExp('[`"]' + word + '[`":]'));
  });
});

describe('the library', () => {
  test.each(readdirSync('assets').filter((f) => f.endsWith('.json')))('%s has no errors', (file) => expect(checkAsset(file.slice(0, -5), JSON.parse(readFileSync(`assets/${file}`, 'utf8')), 60_000).filter((f) => f.level === 'error')).toEqual([]));
});
