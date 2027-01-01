import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { propOf } from '../src/assets/build.ts';
import { sceneOf } from '../src/assets/ways.ts';
import { registry } from '../src/engine/registry.ts';
import { parseScene, type SceneInput } from '../src/engine/scene.ts';
import { box, found, mistakes, recipe, type Json } from './recipes.ts';

const read = (file: string): SceneInput => JSON.parse(readFileSync(file, 'utf8')) as SceneInput;
const cardOf = (input: Json) => propOf('test', input).recipe!.card;
/** A board that a hand can close round. */
const held = { size: [0.12, 0.24, 0.02], grip: { at: [0, 0.06, 0], thumb: 'up', fingers: 'left' }, stands: ['table', 'hand'] }, board = { ...box, size: [0.12, 0.24, 0.02], at: [0, 0.12, 0] };

describe('a way becomes a scene', () => {
  const way = { name: 'carried', pose: ['carry', 'stroll'], hands: { L: 'grip' }, reach: { handL: [0.3, 0.6, 0.2] }, gaze: [0.01, 0], hand: 'L', rotation: [28, 0, 0], options: { open: 1 }, camera: { angle: [50, 30], zoom: 0.9 } };
  const card = cardOf(recipe({ card: { ...held, ways: [way, { name: 'on a desk', pose: 'adjust', with: [{ id: 'desk', position: [0, 0, 0.6] }, { id: 'mug', on: 'test' }], on: 'desk', meet: { to: 'handR', at: 'side' } }] } }));

  test('in the words of a scene file', () => {
    expect(sceneOf('test', card)).toEqual({ mascot: 'dev', pose: 'carry', face: { name: 'smile', gaze: [0.01, 0] }, hands: { L: 'grip' }, reach: { handL: [0.3, 0.6, 0.2] }, props: [{ id: 'test', hand: 'L', rotation: [28, 0, 0], options: { open: 1 } }], camera: { angle: 50, zoom: 0.9 } });
  });
  test('with the next pose, the next angle and other options', () => {
    const scene = sceneOf('test', card, card.ways[0], { pose: 1, angle: 1, options: { color: 'red' } });
    expect([scene.pose, scene.camera!.angle, scene.props![0]!.options]).toEqual(['stroll', 30, { open: 1, color: 'red' }]);
  });
  test('what it stands on comes before it, what stands on it after it', () => {
    expect(sceneOf('test', card, card.ways[1]).props).toEqual([{ id: 'desk', position: [0, 0, 0.6] }, { id: 'test', on: 'desk', meet: { to: 'handR', at: 'side' } }, { id: 'mug', on: 'test' }]);
  });
  test('without a place it stands beside him: on a desk, or on the ground', () => {
    const beside = (stands: string[]): string[] => sceneOf('test', cardOf(recipe({ card: { stands, ways: [{ name: 'stood beside him' }] } }))).props!.map((p) => `${p.id}${p.on ? ` on ${p.on}` : ''}`);
    expect(beside(['table'])).toEqual(['desk', 'test on desk']);
    expect(beside(['floor'])).toEqual(['test']);
  });
});

describe('a way with mistakes', () => {
  test('in the file', () => {
    const said = (way: Json): string => mistakes(recipe({ card: { ...held, ways: [way] } })).join('\n');
    expect(said({ pose: 'hold' })).toMatch(/card\.ways\[0\]\.name: is missing/);
    expect(said({ name: 'held', rotate: [0, 0, 0] })).toMatch(/card\.ways\[0\]\.rotate: there is no field "rotate" in card\.ways\[0\].*rename card\.ways\[0\]\.rotate to "rotation"/);
    expect(said({ name: 'held', hands: { R: 'grab' } })).toMatch(/card\.ways\[0\]\.hands\.R: there is no choice "grab"/);
    expect(said({ name: 'held', camera: { angle: 'frnt' } })).toMatch(/card\.ways\[0\]\.camera\.angle: .*"frnt"/);
  });
  test('asset check looks at the scene of each, and says what to change in the card', () => {
    const bad = (way: Json): string => found(recipe({ parts: [board], card: { ...held, ways: [{ name: 'held', camera: { framing: 'waist' }, ...way }] } }));
    expect(bad({ hand: 'R', pose: 'hold', rotation: [0, 0, 0] })).not.toMatch(/error/);
    expect(bad({ hand: 'R', pose: 'stand' })).toMatch(/error reach card\.ways\[0\]: "held": .*shape is "relaxed".* -> .*card\.ways\[0\]\.hands\.R/);
    expect(bad({ hand: 'R', pose: 'hlod' })).toMatch(/error file card\.ways\[0\]\.pose: "held": there is no pose "hlod".* -> set card\.ways\[0\]\.pose to "hold"/);
    expect(bad({ hand: 'R', pose: 'hold', options: { colour: 1 } })).toMatch(/error file card\.ways\[0\]\.options\.colour: /);
    expect(bad({ on: 'desk', with: [{ id: 'desc' }] })).toMatch(/error file card\.ways\[0\]\.with\[0\]\.id: .*set card\.ways\[0\]\.with\[0\]\.id to "desk"/);
  });
  test('a second pose and a second angle are looked at too', () => {
    const bad = (way: Json): string => found(recipe({ parts: [board], card: { ...held, ways: [{ name: 'held', hand: 'R', ...way }] } }));
    expect(bad({ pose: ['hold', 'stand'] })).toMatch(/card\.ways\[0\]: "held", with the pose "stand": /);
    expect(bad({ pose: 'hold', camera: { angle: [0, 180] } })).not.toMatch(/with the pose/);
  });
});

/** What a way must bring back: where everything is. Faces, colours and places are free. */
const placing = (scene: SceneInput, id: string) => {
  const { pose, hands, reach, headTurn, camera, props, face } = parseScene(scene), gaze = typeof face === 'object' ? face.gaze : undefined;
  return { pose, hands, reach, headTurn, gaze, camera, own: props.filter((p) => p.id === id).map(({ options: _, seed: _s, position = [0, 0, 0], ...p }) => ({ ...p, position })) };
};

describe('the approved scenes', () => {
  // A scene that shows nothing but Dev, and the small things that only decorate a desk, need no way.
  const files = readdirSync('scenes').filter((f) => /^(lib|try)-/.test(f));
  test.each(files)('%s comes back from a way of an asset in it', (file) => {
    const scene = read(`scenes/${file}`);
    if (!scene.props?.length) return;
    const again = scene.props.some(({ id }) => { const { card } = registry.props.get(id)!.recipe!; return card.ways.some((w) => JSON.stringify(placing(sceneOf(id, card, w), id)) === JSON.stringify(placing(scene, id))); });
    expect(again, `${scene.props.map((p) => p.id).join(', ')}`).toBe(true);
  });
  test('every asset has a way', () => expect([...registry.props.values()].filter((p) => !p.recipe!.card.ways.length).map((p) => p.id)).toEqual([]));
  test('the first way of the toolbox hangs it level, as in its approved scene', () => {
    const { card } = registry.props.get('toolbox')!.recipe!;
    expect(sceneOf('toolbox', card).props).toEqual([{ id: 'toolbox', hand: 'L', rotation: [28, 0, 0] }]);
  });
});
