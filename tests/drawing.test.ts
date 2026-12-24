import { afterAll, beforeAll, expect, test } from 'vitest';
import type { SceneInput } from '../src/engine/scene.ts';
import { openEngine, type Engine } from '../tools/browser.ts';

// Software drawing, so this also runs on a machine without a graphics card.
let engine: Engine;
beforeAll(async () => { engine = await openEngine('cpu'); });
afterAll(async () => { await engine?.close(); });

const draw = async (scene: SceneInput, on = engine) =>
  (await on.page.evaluate((s) => window.mascot.render(s, {}, 'draft'), scene)).png;

const walk = (t: number): SceneInput => ({ mascot: 'placeholder', pose: 'walk', backdrop: 'room', camera: { angle: 'side' }, size: [240, 240], t });

test('the same scene and time give the same picture, whatever was drawn before', async () => {
  const first = await draw(walk(0.3));
  const other = await draw(walk(0.7));
  expect(other).not.toBe(first);
  expect(await draw(walk(0.3))).toBe(first);

  const fresh = await openEngine('cpu');
  try { expect(await draw(walk(0.3), fresh)).toBe(first); } finally { await fresh.close(); }
});

test('flat areas have exactly the palette colour', async () => {
  const counts = await engine.page.evaluate(async () => {
    const { png } = await window.mascot.render({ mascot: 'placeholder', size: [300, 300] }, {}, 'normal');
    const image = new Image();
    image.src = `data:image/png;base64,${png}`;
    await image.decode();
    const canvas = new OffscreenCanvas(300, 300), ctx = canvas.getContext('2d')!;
    ctx.drawImage(image, 0, 0);
    const { data } = ctx.getImageData(0, 0, 300, 300);
    const found: Record<string, number> = {};
    for (let i = 0; i < data.length; i += 4) {
      const hex = `#${[data[i]!, data[i + 1]!, data[i + 2]!].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
      found[hex] = (found[hex] ?? 0) + 1;
    }
    return found;
  });
  for (const colour of ['#e0913a', '#b46d24', '#4a5f8a', '#35466b', '#c7d2de', '#000000', '#ffffff']) expect(counts[colour], colour).toBeGreaterThan(20);
});
