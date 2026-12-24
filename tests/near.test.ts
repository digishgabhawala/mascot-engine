import { expect, test } from 'vitest';
import { Grid, TILE, tilesToDraw } from '../src/engine/near.ts';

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
