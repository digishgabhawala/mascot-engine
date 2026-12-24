import { afterAll, beforeAll, expect, test } from 'vitest';
import type { SceneInput } from '../src/engine/scene.ts';
import { openEngine, type Engine } from '../tools/browser.ts';

let engine: Engine;
beforeAll(async () => { engine = await openEngine('cpu'); });
afterAll(async () => { await engine?.close(); });

// A figure that moves in front of a place, with a hand that shades a desk, steam, a drawing that draws itself, confetti, and a camera that goes round.
const films: Record<string, SceneInput> = {
  coffee: { mascot: 'dev', pose: 'hold', props: [{ id: 'desk', position: [0, 0, 0.6] }, { id: 'mug', hand: 'R', options: { steam: true } }], backdrop: 'homeDesk', camera: { framing: 'waist', zoom: 0.8 }, size: [220, 220], motion: { duration: 4, moves: ['sip'] } },
  screen: { mascot: 'dev', props: [{ id: 'monitor', position: [0.6, 0.6, 0] }, { id: 'confetti' }], camera: { zoom: 0.8 }, size: [240, 240], motion: { duration: 3, moves: ['cheer'], props: { monitor: { drawn: [{ at: 0.2, to: 0 }, { at: 0.8, to: 1, take: 1.5 }] } } } },
  round: { mascot: 'placeholder', size: [160, 200], motion: { duration: 2, camera: { angle: [{ at: 0.5, to: 40 }, { at: 1.4, to: 0 }] } } },
};
for (const [name, scene] of Object.entries(films)) test(`a film that draws only what changed shows the same as drawing every picture anew: ${name}`, async () => {
  const worst = await engine.page.evaluate((s) => {
    const renderer = window.mascot.renderer(), film = window.mascot.open(s, { fps: 4 }), inTurn: Uint8Array[] = [];
    for (let i = 0; i < film.count; i++) { film.draw(i); inTurn.push(renderer.readPixels()); }
    let most = 0, off = 0;
    for (let i = 0; i < film.count; i++) {
      film.move(i);
      renderer.render(film.stage);
      renderer.readPixels().forEach((v, k) => { const d = Math.abs(v - inTurn[i]![k]!); if (d) { off++; most = Math.max(most, d); } });
    }
    const pixels = film.count * film.width * film.height;
    film.close();
    return { most, off, share: off / pixels };
  }, scene);
  expect(worst).toEqual({ most: 0, off: 0, share: 0 });
});

test('a picture in which nothing changed is not drawn again', async () => {
  expect(await engine.page.evaluate(() => {
    const renderer = window.mascot.renderer(), film = window.mascot.open({ mascot: 'dev', size: [120, 120], motion: { duration: 2, life: 0 } }), drawn: boolean[] = [];
    for (const i of [0, 1, 2, 3]) { film.move(i); drawn.push(renderer.render(film.stage, 'normal', { film: true })); }
    film.close();
    return drawn;
  })).toEqual([true, false, false, false]);
});
