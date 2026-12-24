import * as THREE from 'three';
import { buildStage, parseScene, type BuiltStage, type JointName, type Quality, type SceneInput } from '../engine/index.ts';
import { blank, getRenderer, type Drawn } from './draw.ts';

/** A moving scene, built once and drawn picture by picture. Runs in any browser. */
export interface Film {
  /** Pictures in all, and seconds from one to the next. In a loop the one after the last would be the first again. */
  count: number;
  step: number;
  width: number;
  height: number;
  buildMs: number;
  stage: BuiltStage;
  /** Moves everything to picture `i` and returns the milliseconds it took. */
  move(i: number): number;
  /**
   * Draws the present picture, or picture `i`. The canvas belongs to the renderer and is used again
   * for the next picture. Goes fastest when nothing else is drawn in between.
   */
  draw(i?: number): HTMLCanvasElement | OffscreenCanvas;
  close(): void;
}

export function openFilm(input: unknown, { fps = 24, size }: { fps?: number; size?: number | undefined } = {}, quality?: Quality): Film {
  const spec = parseScene(input);
  if (!spec.motion) throw new Error('This scene does not move. Add "motion": {} for a loop that only looks alive, or see "Movement" in the README');
  if (size) spec.size = [Math.round((spec.size[0] * size) / spec.size[1]), size];
  // Video formats store colour for 2 x 2 pixels, so both sides must be even.
  spec.size = [spec.size[0] - (spec.size[0] % 2), spec.size[1] - (spec.size[1] % 2)];
  const start = performance.now(), stage = buildStage(spec), engine = getRenderer(), { duration, loop } = spec.motion;
  const count = Math.max(2, Math.round(duration * fps));
  return {
    count, step: loop ? duration / count : duration / (count - 1), width: spec.size[0], height: spec.size[1], buildMs: performance.now() - start, stage,
    move(i) { const before = performance.now(); stage.setTime(i * this.step); return performance.now() - before; },
    draw(i) { if (i !== undefined) this.move(i); engine.render(stage, quality, { film: true }); return engine.canvas; },
    close: () => stage.dispose(),
  };
}

const INK = '#222222', SHEET = '#e3e6ea';
export interface StripOptions { every: number; columns?: number; cell: number; from?: number; to?: number }

/** Every nth picture side by side, to judge movement without watching it. */
export function drawStrip(input: SceneInput, { every, columns, cell, from = 0, to = Infinity }: StripOptions, quality?: Quality): Drawn {
  const film = openFilm(input, { size: cell }, quality), start = performance.now();
  try {
    const wanted: number[] = [];
    for (let i = 0; i < film.count; i += every) if (i * film.step >= from - 1e-6 && i * film.step <= to + 1e-6) wanted.push(i);
    const cols = columns ?? Math.min(8, wanted.length), gap = 6, text = 20, w = film.width, rows = Math.ceil(wanted.length / cols);
    const [canvas, ctx] = blank(cols * (w + gap) + gap, rows * (cell + text + gap) + gap, SHEET);
    ctx.fillStyle = INK;
    ctx.font = '13px Arial, sans-serif';
    wanted.forEach((i, k) => {
      const x = gap + (k % cols) * (w + gap), y = gap + Math.floor(k / cols) * (cell + text + gap);
      ctx.drawImage(film.draw(i), x, y);
      ctx.fillText(`${(i * film.step).toFixed(2)} s`, x + 3, y + cell + 15);
    });
    return { canvas, buildMs: film.buildMs, drawMs: performance.now() - start };
  } finally { film.close(); }
}

const FOLLOWED: readonly (readonly [JointName, string])[] = [['head', '#d02f7b'], ['wristL', '#1467d8'], ['wristR', '#e0641b'], ['elbowL', '#7db2f5'], ['elbowR', '#f3b48c'], ['hips', '#5b5b5b']];

/**
 * Left: neighbouring pictures laid over each other, with the paths of head, wrists and elbows. One dot
 * is one picture, so wide gaps are fast and close dots are slow. Right: the speed of each over time,
 * where a jerk is a spike and a hold is a flat line.
 */
export function drawPaths(input: SceneInput, { every, cell, from = 0, to = Infinity }: StripOptions, quality?: Quality): Drawn {
  const film = openFilm(input, { size: cell }, quality), start = performance.now(), { stage, count, step, width: w } = film;
  try {
    const [canvas, ctx] = blank(w * 2 + 90, cell + 20, '#ffffff'), points = FOLLOWED.map(() => [] as THREE.Vector3[]);
    let laid = 0;
    for (let i = 0; i < count; i++) {
      const t = i * step, inside = t >= from - 1e-6 && t <= to + 1e-6;
      if (inside && i % every === 0) { ctx.globalAlpha = 1 / ++laid; ctx.drawImage(film.draw(i), 0, 0); } else stage.setTime(t);
      stage.scene.updateMatrixWorld(true);
      FOLLOWED.forEach(([joint], k) => points[k]!.push(jointAt(stage, joint)));
    }
    ctx.globalAlpha = 0.45;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, cell);
    ctx.globalAlpha = 1;
    const left = w + 60, wide = w - 10, high = cell - 40, speeds = points.map((row) => row.map((p, i) => p.distanceTo(row[(i + count - 1) % count]!) / step));
    if (!stage.moving?.loop) speeds.forEach((row) => { row[0] = 0; });
    const top = Math.max(0.05, ...speeds.flat());
    FOLLOWED.forEach(([joint, colour], k) => {
      ctx.fillStyle = ctx.strokeStyle = colour;
      points[k]!.forEach((p, i) => {
        if (i * step < from - 1e-6 || i * step > to + 1e-6) return;
        const q = p.clone().project(stage.camera);
        ctx.beginPath();
        ctx.arc(((q.x + 1) * w) / 2, ((1 - q.y) * cell) / 2, i === 0 ? 5 : 2.4, 0, 7);
        ctx.fill();
      });
      ctx.lineWidth = 2;
      ctx.beginPath();
      speeds[k]!.forEach((v, i) => { const x = left + (wide * i) / count, y = 20 + high * (1 - v / top); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
      ctx.stroke();
      ctx.font = '14px Arial, sans-serif';
      ctx.fillText(joint, left + 8 + k * 62, 14);
    });
    ctx.fillStyle = ctx.strokeStyle = INK;
    ctx.lineWidth = 1;
    ctx.strokeRect(left, 20, wide, high);
    ctx.fillText(`${top.toFixed(2)} m/s`, w + 2, 32);
    for (let s = 0; s * 0.5 <= count * step + 1e-6; s++) ctx.fillText(`${s * 0.5}`, left + (wide * s * 0.5) / (count * step) - 6, high + 36);
    return { canvas, buildMs: film.buildMs, drawMs: performance.now() - start };
  } finally { film.close(); }
}
const jointAt = (stage: BuiltStage, joint: JointName) => stage.character.joints[joint].getWorldPosition(new THREE.Vector3());

/** Sends every picture as raw pixels (RGBA, top row first) to `url`, in order: a video encoder can take them as they are. */
export async function sendFilm(input: SceneInput, url: string, options: { fps: number; size?: number }, quality: Quality = 'film') {
  const film = openFilm(input, options, quality), start = performance.now();
  let moveMs = 0, sending: Promise<unknown> = Promise.resolve();
  try {
    for (let i = 0; i < film.count; i++) {
      moveMs += film.move(i);
      film.draw();
      const pixels = getRenderer().readPixels();
      await sending; // the one before; meanwhile this one was drawn
      // A Blob goes out nine times faster than bare bytes, which the driver of the hidden browser copies for its log.
      sending = fetch(url, { method: 'POST', body: new Blob([pixels as Uint8Array<ArrayBuffer>]) }).then((r) => { if (!r.ok) throw new Error('The encoder does not take any more pictures'); });
    }
    await sending;
    return { count: film.count, width: film.width, height: film.height, buildMs: film.buildMs, moveMs, drawMs: performance.now() - start };
  } finally { film.close(); }
}
