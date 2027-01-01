import { registry, type Quality } from '../engine/index.ts';
import { canvasOf, drawAsset, drawCompare, drawScene, drawSheet, getRenderer, magnify, type Drawn } from './draw.ts';
import { drawPaths, drawStrip, openFilm, sendFilm } from './film.ts';
import { makeFile } from './save.ts';
import { drawSlides } from './slides.ts';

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

const base64 = (data: Uint8Array): Promise<string> => new Promise((ok) => {
  const reader = new FileReader();
  reader.onload = () => ok(String(reader.result).split(',')[1]!);
  reader.readAsDataURL(new Blob([data as Uint8Array<ArrayBuffer>]));
});

/** What the command line may call. */
const api = {
  driver: () => getRenderer().driver,
  /** For checks inside the page. */
  renderer: getRenderer,
  open: openFilm,
  makeFile,
  names: () => ({
    mascots: [...registry.characters.keys()], poses: [...registry.poses.keys()], faces: [...registry.faces.keys()],
    props: [...registry.props.keys()], backdrops: [...registry.backdrops.keys()],
    own: Object.fromEntries([...registry.characters].map(([id, d]) => [id, { poses: Object.keys(d.poses ?? {}), faces: Object.keys(d.faces ?? {}) }])),
  }),
  render: (scene: unknown, look: Look, quality?: Quality) => finish(drawScene(scene, quality), look),
  sheet: (cells: Parameters<typeof drawSheet>[0], options: Parameters<typeof drawSheet>[1], look: Look, quality?: Quality) => finish(drawSheet(cells, options, quality), look),
  asset: (id: string, recipe: unknown, options: Parameters<typeof drawAsset>[2], look: Look, quality?: Quality) => finish(drawAsset(id, recipe, options, quality), look),
  compare: async (scene: Parameters<typeof drawCompare>[0], reference: string, options: Parameters<typeof drawCompare>[2], look: Look, quality?: Quality) =>
    finish(await drawCompare(scene, reference, options, quality), look),
  strip: (scene: Parameters<typeof drawStrip>[0], options: Parameters<typeof drawStrip>[1], look: Look, quality?: Quality) => finish(drawStrip(scene, options, quality), look),
  paths: (scene: Parameters<typeof drawPaths>[0], options: Parameters<typeof drawPaths>[1], look: Look, quality?: Quality) => finish(drawPaths(scene, options, quality), look),
  film: sendFilm,
  slides: async (list: unknown, quality?: Quality) => {
    const { pages, pdf } = await drawSlides(list, quality);
    return { pages: await Promise.all(pages.map(({ pixels, ...times }) => finish({ canvas: canvasOf(pixels), ...times }))), pdf: await base64(pdf) };
  },
  menu: () => [...registry.moves.values()].map(({ id, says, whole, needs, times, length }) => ({ id, says, whole: !!whole, needs, seconds: whole ? undefined : length(times) })),
};
export type HeadlessApi = typeof api;
declare global { interface Window { mascot: HeadlessApi } }
window.mascot = api;
