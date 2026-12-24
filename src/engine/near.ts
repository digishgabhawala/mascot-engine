/**
 * Lines cover a small part of a picture, and growing them is most of the work. So each drawing is
 * split into small tiles, and lines are grown only in the tiles that can matter.
 *
 * The result is the same to the last bit as growing them everywhere. Before pass k a line start can
 * have travelled no further than the steps made so far, and after it only what lies within the steps
 * still to come can change a pixel that a line covers. Everything else is left out.
 */
export const TILE = 8;

/** Per tile, how many pixels its lines reach: 0 = no line starts here. Two bytes, low one first. Must agree with `cover` in shaders.ts. */
export const markFrag = (maxHalfWidth: number): string => /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler2D;
uniform sampler2D uEdge;
uniform float uPxPerMetre;
layout(location = 0) out vec4 outMark;
void main() {
  ivec2 size = textureSize(uEdge, 0), corner = ivec2(gl_FragCoord.xy) * ${TILE};
  float far = 0.0;
  for (int y = 0; y < ${TILE}; y++) for (int x = 0; x < ${TILE}; x++) {
    ivec2 p = corner + ivec2(x, y);
    if (p.x >= size.x || p.y >= size.y) continue;
    vec4 e = texelFetch(uEdge, p, 0);
    if (e.a == 0.0) continue;
    float inside = clamp((e.a - 0.1) / 0.8, 0.0, 1.0);
    // The wider side of the line, half a pixel for its place, half for its soft edge, one to be safe.
    far = max(far, 2.0 * e.b * ${maxHalfWidth} * uPxPerMetre * (e.a < 0.99 ? max(inside, 1.0 - inside) : 0.5) + 2.0);
  }
  far = min(ceil(far), 65535.0);
  outMark = vec4(mod(far, 256.0), floor(far / 256.0), 0.0, 0.0) / 255.0;
}`;

/** A run of tiles in one row: from tile `x0` up to, not including, `x1`. */
export type Run = [x0: number, x1: number, y: number];

/**
 * Which tiles each spreading pass must draw. `reach` holds the marks, `steps` the distances jumped,
 * pass by pass. The first entry is for the seeds, the others for the passes in order.
 */
export function tilesToDraw(reach: ArrayLike<number>, across: number, down: number, steps: readonly number[]): Run[][] {
  const FAR = 1e9, n = across * down;
  // Distance to the nearest tile with a line, and the same less what that line reaches; both in pixels, tile by tile.
  const start = new Float64Array(n), left = new Float64Array(n);
  for (let i = 0; i < n; i++) { const r = reach[i]!; start[i] = r ? 0 : FAR; left[i] = r ? -r : FAR; }
  const from = (i: number, j: number) => {
    if (start[j]! + TILE < start[i]!) start[i] = start[j]! + TILE;
    if (left[j]! + TILE < left[i]!) left[i] = left[j]! + TILE;
  };
  // Two sweeps give the exact distance when a diagonal step counts as much as a straight one.
  for (let y = 0; y < down; y++) for (let x = 0; x < across; x++) {
    const i = y * across + x;
    if (x) from(i, i - 1);
    if (y) { from(i, i - across); if (x) from(i, i - across - 1); if (x < across - 1) from(i, i - across + 1); }
  }
  for (let y = down - 1; y >= 0; y--) for (let x = across - 1; x >= 0; x--) {
    const i = y * across + x;
    if (x < across - 1) from(i, i + 1);
    if (y < down - 1) { from(i, i + across); if (x) from(i, i + across - 1); if (x < across - 1) from(i, i + across + 1); }
  }
  // Between the nearest pixels of two tiles lies almost one tile less than between the tiles.
  const gap = TILE - 1;
  const runs = (travelled: number, toCome: number): Run[] => {
    const out: Run[] = [];
    for (let y = 0; y < down; y++) {
      let x0 = -1;
      for (let x = 0; x <= across; x++) {
        const i = y * across + x, on = x < across && start[i]! - gap <= travelled && left[i]! - gap <= toCome;
        if (on && x0 < 0) x0 = x;
        if (!on && x0 >= 0) { out.push([x0, x, y]); x0 = -1; }
      }
    }
    return out;
  };
  let travelled = 0, toCome = steps.reduce((a, b) => a + b, 0);
  return [runs(0, toCome), ...steps.map((s) => { travelled += s; toCome -= s; return runs(travelled, toCome); })];
}
