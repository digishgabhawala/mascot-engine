import type { Quality, SceneInput } from '../engine/index.ts';
import { drawScene } from './draw.ts';
import { pdfOf } from './pdf.ts';

/**
 * A set of pictures that belong together. `shared` holds what all have in common: mascot, size,
 * place, light, camera. Each slide is a scene that adds its own or changes single fields.
 */
export interface SlideList { shared?: Partial<SceneInput>; slides: Partial<SceneInput>[] }

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
/** `own` wins; objects are joined field by field, lists are replaced. */
function join(shared: unknown, own: unknown): unknown {
  if (!isObject(shared) || !isObject(own)) return own === undefined ? shared : own;
  // Naming another place or pose starts afresh, so options of the shared one do not end up in it.
  for (const name of ['id', 'name']) if (own[name] !== undefined && own[name] !== shared[name]) return own;
  return Object.fromEntries([...new Set([...Object.keys(shared), ...Object.keys(own)])].map((k) => [k, join(shared[k], own[k])]));
}

export function readSlides(input: unknown): SceneInput[] {
  const list = input as SlideList;
  if (!isObject(input) || !Array.isArray(list.slides) || !list.slides.length) throw new Error('A slide list needs "slides": [ ...scenes ], and may have "shared": { fields for all of them }');
  const extra = Object.keys(input).filter((k) => k !== 'slides' && k !== 'shared');
  if (extra.length) throw new Error(`Slide list: unknown field ${extra.map((k) => `"${k}"`).join(', ')}. Put what all slides have in common into "shared"`);
  return list.slides.map((s) => join({ size: [1080, 1350], ...list.shared }, s) as SceneInput);
}

/** Draws all slides, and one PDF with a page for each. Pages must have one size. */
export async function drawSlides(input: unknown, quality?: Quality): Promise<{ pages: { canvas: HTMLCanvasElement; buildMs: number; drawMs: number }[]; pdf: Uint8Array }> {
  const pages = readSlides(input).map((scene, i) => {
    try { return drawScene(scene, quality); } catch (e) { throw new Error(`Slide ${i + 1}: ${(e as Error).message}`); }
  });
  const [first] = pages;
  if (pages.some(({ canvas: c }) => c.width !== first!.canvas.width || c.height !== first!.canvas.height)) throw new Error('All slides must have the same size. Put "size" into "shared"');
  return { pages, pdf: await pdfOf(pages.map((p) => p.canvas)) };
}
