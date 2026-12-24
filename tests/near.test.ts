import { afterAll, beforeAll, expect, test } from 'vitest';
import type { SceneInput } from '../src/engine/scene.ts';
import { Grid, TILE, tilesToDraw } from '../src/engine/near.ts';
import { openEngine, type Engine } from '../tools/browser.ts';

let engine: Engine;
beforeAll(async () => { engine = await openEngine('cpu'); });
afterAll(async () => { await engine?.close(); });

test('tiles further from a line than it reaches are left out, and near ones never', () => {
  const across = 40, down = 30, grid = new Grid(across * TILE - 3, down * TILE), reach = new Array<number>(across * down).fill(0), steps = [16, 8, 4, 2, 1, 1];
  reach[10 * across + 12] = 13;
  const passes = tilesToDraw(grid, reach, steps);
  expect(passes).toHaveLength(steps.length + 1);
  expect(passes[0]).toEqual([[12, 13, 10]]);
  // Last pass: every tile with a pixel within 13 of a pixel of the tile with the line, and no other.
  const drawn = new Set(passes.at(-1)!.flatMap(([a, b, y]) => Array.from({ length: b - a }, (_, i) => `${a + i},${y}`)));
  for (let y = 0; y < down; y++) for (let x = 0; x < across; x++) {
    const far = Math.max(Math.abs(x - 12), Math.abs(y - 10)), gap = far ? (far - 1) * TILE + 1 : 0;
    expect(drawn.has(`${x},${y}`), `tile ${x},${y}`).toBe(gap <= 13);
  }
  expect(tilesToDraw(grid, new Array<number>(across * down).fill(0), steps).flat()).toEqual([]);
});

// Every kind of line: heavy and fine, ink strokes, see-through parts, a close-up with very wide lines, an odd size.
const scenes: Record<string, SceneInput> = {
  room: { mascot: 'dev', pose: 'hold', props: [{ id: 'mug', hand: 'R', options: { steam: true } }], backdrop: 'homeDesk', camera: { framing: 'waist', angle: 30 }, size: [270, 270] },
  close: { mascot: 'dev', face: 'smile', camera: { framing: 'closeup', angle: 20 }, lines: 1.5, size: [301, 203] },
  plain: { mascot: 'placeholder', pose: 'walk', size: [200, 240] },
};
for (const [name, scene] of Object.entries(scenes)) test(`growing lines only where they can be gives the same picture to the last bit: ${name}`, async () => {
  const [near, everywhere] = await engine.page.evaluate(async (s) => {
    const renderer = window.mascot.renderer(), pictures: string[] = [];
    try { for (renderer.everywhere of [false, true]) pictures.push((await window.mascot.render(s, {}, 'normal')).png); } finally { renderer.everywhere = false; }
    return pictures;
  }, scene);
  expect(near === everywhere).toBe(true);
});
