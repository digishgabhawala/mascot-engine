import * as THREE from 'three';
import { MascotRenderer, buildStage, parseScene, type Quality, type SceneInput } from '../engine/index.ts';
import { propOf } from '../assets/build.ts';
import { pick, registry } from '../engine/registry.ts';
import { parseOptions } from '../engine/scene.ts';
import { markObject } from '../engine/surface.ts';
import type { Pixels } from './pdf.ts';

export interface Drawn { canvas: HTMLCanvasElement; buildMs: number; drawMs: number }

let renderer: MascotRenderer | undefined;
/** One for the page, or for the worker, where there is no document to make a canvas. */
export const getRenderer = (): MascotRenderer => (renderer ??= new MascotRenderer(typeof document === 'undefined' ? new OffscreenCanvas(1, 1) : undefined));

/** Scene in, pixels out. */
export function drawPixels(input: unknown, quality?: Quality): { pixels: Pixels; buildMs: number; drawMs: number } {
  const spec = parseScene(input);
  const engine = getRenderer();
  const start = performance.now();
  const stage = buildStage(spec);
  const built = performance.now();
  try {
    engine.render(stage, quality);
    const data = new Uint8ClampedArray(engine.readPixels().buffer), { width, height } = engine.canvas;
    return { pixels: { data, width, height }, buildMs: built - start, drawMs: performance.now() - built };
  } finally { stage.dispose(); }
}

/** Scene in, picture out. The returned canvas is a copy, so the next drawing does not change it. */
export function drawScene(input: unknown, quality?: Quality): Drawn {
  const { pixels, ...times } = drawPixels(input, quality);
  return { canvas: canvasOf(pixels), ...times };
}

export function canvasOf({ data, width, height }: Pixels): HTMLCanvasElement {
  const [canvas, ctx] = blank(width, height);
  ctx.putImageData(new ImageData(data, width, height), 0, 0);
  return canvas;
}

export function blank(width: number, height: number, color = '#ffffff'): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width);
  canvas.height = Math.round(height);
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  return [canvas, ctx];
}

const copyOf = (source: HTMLCanvasElement | OffscreenCanvas): HTMLCanvasElement => {
  const [canvas, ctx] = blank(source.width, source.height);
  ctx.drawImage(source, 0, 0);
  return canvas;
};

/** Cuts out part of a picture and enlarges it without smoothing, to inspect joins and line ends. */
export function magnify(source: HTMLCanvasElement, [x, y, w, h]: [number, number, number, number], zoom: number): HTMLCanvasElement {
  const [canvas, ctx] = blank(w * zoom, h * zoom);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(source, x, y, w, h, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/** One prop by itself, seen from `angle` degrees round its front. Lines are as thick as in a scene. */
export interface PropShot { id: string; options?: Record<string, unknown>; seed?: number; angle: number; size: number; background?: string }

export function drawProp({ id, options = {}, seed = 1, angle, size, background = '#eef2f6' }: PropShot, quality?: Quality): Drawn {
  const start = performance.now();
  const def = pick('prop', registry.props, id), prop = def.create(parseOptions(def.options, options, `${id}.options`), seed);
  prop.follow?.({
    L: { at: new THREE.Vector3(0.11, 0.24, 0), along: new THREE.Vector3(0.2, 1, 0).normalize(), fingers: new THREE.Vector3(0, 0, 1), palm: new THREE.Vector3(-1, 0.2, 0).normalize() },
    R: { at: new THREE.Vector3(-0.11, 0.30, 0), along: new THREE.Vector3(-0.2, 1, 0).normalize(), fingers: new THREE.Vector3(0, 0, 1), palm: new THREE.Vector3(1, 0.2, 0).normalize() },
  });
  const scene = new THREE.Scene();
  markObject(prop.root, id);
  scene.add(prop.root);
  scene.updateMatrixWorld(true);
  const ball = new THREE.Box3().setFromObject(prop.root).getBoundingSphere(new THREE.Sphere());
  const lens = 18, pitch = (12 * Math.PI) / 180, yaw = (angle * Math.PI) / 180, away = (ball.radius * 1.06) / Math.sin((lens * Math.PI) / 360);
  const camera = new THREE.PerspectiveCamera(lens, 1, away * 0.1, away + 10);
  camera.position.copy(ball.center).add(new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(away));
  camera.lookAt(ball.center);
  const built = performance.now(), engine = getRenderer();
  engine.render({ scene, camera, width: size, height: size, background, focus: away }, quality);
  engine.readPixels();
  return { canvas: copyOf(engine.canvas), buildMs: built - start, drawMs: performance.now() - built };
}

/** A prop may ask for a `size` of its own, smaller than the cell. */
export type Cell = { label: string } & ({ scene: SceneInput } | { prop: Omit<PropShot, 'size'> & { size?: number } });

/** Many scenes on one labelled sheet. Each is drawn at its shown size, so line widths are as in a real picture of that size. */
export function drawSheet(cells: Cell[], { columns, cell, title }: { columns?: number; cell: number; title?: string }, quality?: Quality) {
  const pictures = cells.map((c) => {
    const { label } = c;
    if ('prop' in c) return { label, ...drawProp({ size: cell, ...c.prop }, quality) };
    const { scene } = c;
    const [w, h] = scene.size ?? [1080, 1080];
    const k = cell / h;
    return { label, ...drawScene({ ...scene, size: [Math.round(w * k), Math.round(h * k)] }, quality) };
  });
  const cols = columns ?? Math.ceil(Math.sqrt(pictures.length));
  const rows = Math.ceil(pictures.length / cols);
  const gap = 12, text = 26, top = title ? 40 : 0;
  const wide = Math.max(...pictures.map((p) => p.canvas.width));
  const [canvas, ctx] = blank(cols * (wide + gap) + gap, top + rows * (cell + text + gap) + gap, '#e3e6ea');
  ctx.fillStyle = '#222';
  if (title) { ctx.font = '600 20px Arial, sans-serif'; ctx.fillText(title, gap, 28); }
  ctx.font = '16px Arial, sans-serif';
  pictures.forEach((p, i) => {
    const x = gap + (i % cols) * (wide + gap), y = top + gap + Math.floor(i / cols) * (cell + text + gap);
    ctx.drawImage(p.canvas, x + Math.round((wide - p.canvas.width) / 2), y);
    ctx.fillText(p.label, x + 4, y + cell + 18, wide - 8);
  });
  const sum = (k: 'buildMs' | 'drawMs') => pictures.reduce((s, p) => s + p[k], 0);
  return { canvas, buildMs: sum('buildMs'), drawMs: sum('drawMs') };
}

/** An asset that need not be in the library yet: from three sides, small as in a wide scene, and with Dev. */
export function drawAsset(id: string, recipe: unknown, { options = {}, cell }: { options?: Record<string, unknown>; cell: number }, quality?: Quality) {
  const def = propOf(id, recipe), { stands, size: [wide, high] } = def.recipe!.card, prop = { id, options }, table = stands.includes('table');
  registry.props.set(id, def);
  // To his left, on a desk if it belongs on one. The picture grows until both are in it.
  const room = table ? Math.max(0.6, wide + 0.2) : wide, x = 0.42 + room / 2, across = Math.max(2, high + 0.15, room + 1.2);
  const together: SceneInput = { mascot: 'dev', face: 'smile', ...(stands.includes('hand') ? { pose: 'hold', props: [{ ...prop, hand: 'R' }] } : {
    pose: 'stand', camera: { zoom: 2 / across, shift: [-(room / 2) / across, 0] },
    props: table ? [{ id: 'desk', position: [x, 0, 0], options: { width: room } }, { ...prop, on: 'desk', position: [0, 0, 0] }] : [{ ...prop, position: [x, 0, 0] }],
  }) };
  const cells: Cell[] = [...[0, 35, 90].map((angle) => ({ label: `${angle}°`, prop: { ...prop, angle } })), { label: 'small', prop: { ...prop, angle: 20, size: 96 } }, { label: 'with Dev', scene: together }];
  return drawSheet(cells, { columns: cells.length, cell, title: id }, quality);
}

/** Bounding box of everything that differs from the picture's corner colour. */
function contentBox(canvas: HTMLCanvasElement): [number, number, number, number] {
  const { width, height } = canvas;
  const { data } = canvas.getContext('2d')!.getImageData(0, 0, width, height);
  let x0 = width, y0 = height, x1 = 0, y1 = 0;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = (y * width + x) * 4;
    if (Math.abs(data[i]! - data[0]!) + Math.abs(data[i + 1]! - data[1]!) + Math.abs(data[i + 2]! - data[2]!) > 90) {
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
  }
  return x1 < x0 ? [0, 0, width, height] : [x0, y0, x1 - x0 + 1, y1 - y0 + 1];
}

/**
 * Render, reference and a 50% overlay, all the same height. With `fit`, both are first cropped to
 * their figure, so proportions can be compared even when the framing differs. Needs plain backgrounds.
 */
export async function drawCompare(scene: SceneInput, reference: string, { height, fit }: { height: number; fit: boolean }, quality?: Quality) {
  const image = new Image();
  image.src = reference;
  await image.decode();
  const [refCanvas, refCtx] = blank(image.width, image.height);
  refCtx.drawImage(image, 0, 0);
  const [w, h] = scene.size ?? (fit ? [1080, 1080] : [image.width, image.height]);
  const drawn = drawScene({ ...scene, size: [Math.round((w * height) / h), height] }, quality);

  const scaled = (source: HTMLCanvasElement) => {
    const [x, y, bw, bh] = fit ? contentBox(source) : [0, 0, source.width, source.height] as const;
    const [canvas, ctx] = blank((bw * height) / bh, height);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, x, y, bw, bh, 0, 0, canvas.width, height);
    return canvas;
  };
  const mine = scaled(drawn.canvas), theirs = scaled(refCanvas);
  const wide = Math.max(mine.width, theirs.width), gap = 16, text = 30;
  const [canvas, ctx] = blank(wide * 3 + gap * 4, height + text + gap * 2, '#e3e6ea');
  const at = (column: number) => gap + column * (wide + gap);
  const put = (c: HTMLCanvasElement, column: number) => ctx.drawImage(c, at(column) + Math.round((wide - c.width) / 2), gap);
  ctx.fillStyle = '#ffffff';
  for (const c of [0, 1, 2]) ctx.fillRect(at(c), gap, wide, height);
  put(mine, 0);
  put(theirs, 1);
  put(theirs, 2);
  ctx.globalAlpha = 0.5;
  put(mine, 2);
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#222';
  ctx.font = '18px Arial, sans-serif';
  ['render', 'reference', 'overlay 50%'].forEach((t, i) => ctx.fillText(t, at(i) + 4, height + gap + 24));
  return { canvas, buildMs: drawn.buildMs, drawMs: drawn.drawMs };
}
