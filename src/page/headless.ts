import { registry, type Quality } from '../engine/index.ts';
import { drawCompare, drawScene, drawSheet, getRenderer, magnify, type Drawn } from './draw.ts';

export interface Result { png: string; width: number; height: number; buildMs: number; drawMs: number }
type Look = { crop?: [number, number, number, number]; zoom?: number };

async function finish(drawn: Drawn, { crop, zoom = 1 }: Look = {}): Promise<Result> {
  let { canvas } = drawn;
  if (crop || zoom !== 1) canvas = magnify(canvas, crop ?? [0, 0, canvas.width, canvas.height], zoom);
  return {
    png: canvas.toDataURL('image/png').split(',')[1]!,
    width: canvas.width, height: canvas.height, buildMs: drawn.buildMs, drawMs: drawn.drawMs,
  };
}

/** What the command line may call. */
const api = {
  driver: () => getRenderer().driver,
  names: () => ({
    mascots: [...registry.characters.keys()], poses: [...registry.poses.keys()], faces: [...registry.faces.keys()],
    props: [...registry.props.keys()], backdrops: [...registry.backdrops.keys()],
    own: Object.fromEntries([...registry.characters].map(([id, d]) => [id, { poses: Object.keys(d.poses ?? {}), faces: Object.keys(d.faces ?? {}) }])),
  }),
  render: (scene: unknown, look: Look, quality?: Quality) => finish(drawScene(scene, quality), look),
  sheet: (cells: Parameters<typeof drawSheet>[0], options: Parameters<typeof drawSheet>[1], look: Look, quality?: Quality) => finish(drawSheet(cells, options, quality), look),
  compare: async (scene: Parameters<typeof drawCompare>[0], reference: string, options: Parameters<typeof drawCompare>[2], look: Look, quality?: Quality) =>
    finish(await drawCompare(scene, reference, options, quality), look),
};
export type HeadlessApi = typeof api;
declare global { interface Window { mascot: HeadlessApi } }
window.mascot = api;
