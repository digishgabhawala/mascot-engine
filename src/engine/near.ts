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

/** Further than any picture is wide, and small enough for whole numbers of 32 bits. */
const AWAY = 1 << 28;
/** Between the nearest pixels of two tiles lies almost one tile less than between the tiles. */
const GAP = TILE - 1;

/** A picture divided into tiles. Plain loops: this runs for every shifted drawing of every picture. */
export class Grid {
  readonly across: number;
  readonly down: number;
  readonly size: number;
  constructor(width: number, height: number) { this.across = Math.ceil(width / TILE); this.down = Math.ceil(height / TILE); this.size = this.across * this.down; }

  /**
   * How far each tile is from the marked ones, in pixels between their nearest pixels. With `less`,
   * the mark itself is taken off: how far it is to where that mark reaches.
   */
  distances(marks: ArrayLike<number>, less = false): Int32Array {
    const { across, down, size } = this, wide = across + 2;
    // A border all round saves asking for the edge of the picture.
    const far = new Int32Array(wide * (down + 2)).fill(AWAY);
    for (let y = 0, i = 0; y < down; y++) for (let x = 0, k = (y + 1) * wide + 1; x < across; x++, i++, k++) { const m = marks[i]!; if (m) far[k] = less ? -m : 0; }
    // Two sweeps give the exact distance when a diagonal step counts as much as a straight one.
    for (let y = 1; y <= down; y++) for (let k = y * wide + 1, end = k + across; k < end; k++) {
      const v = Math.min(far[k - 1]!, far[k - wide - 1]!, far[k - wide]!, far[k - wide + 1]!) + TILE;
      if (v < far[k]!) far[k] = v;
    }
    for (let y = down; y >= 1; y--) for (let k = y * wide + across, end = k - across; k > end; k--) {
      const v = Math.min(far[k + 1]!, far[k + wide - 1]!, far[k + wide]!, far[k + wide + 1]!) + TILE;
      if (v < far[k]!) far[k] = v;
    }
    const out = new Int32Array(size);
    for (let y = 0, i = 0; y < down; y++) for (let x = 0, k = (y + 1) * wide + 1; x < across; x++, i++, k++) out[i] = far[k]! - GAP;
    return out;
  }

  /** The tiles that lie within `px` pixels of the marked ones. */
  within(marks: ArrayLike<number>, px: number): Uint8Array {
    const far = this.distances(marks), out = new Uint8Array(this.size);
    for (let i = 0; i < out.length; i++) out[i] = far[i]! <= px ? 1 : 0;
    return out;
  }

  runs(on: Uint8Array): Run[] {
    const out: Run[] = [], { across, down } = this;
    for (let y = 0, i = 0; y < down; y++) {
      let x0 = -1;
      for (let x = 0; x < across; x++, i++) {
        if (on[i]) { if (x0 < 0) x0 = x; } else if (x0 >= 0) { out.push([x0, x, y]); x0 = -1; }
      }
      if (x0 >= 0) out.push([x0, across, y]);
    }
    return out;
  }
}

/**
 * Which tiles each spreading pass must draw. `reach` holds the marks, `steps` the distances jumped,
 * pass by pass. The first entry is for the seeds, the others for the passes in order. With `wanted`,
 * the distances from the tiles that will be shown, only what can change those is drawn.
 */
export function tilesToDraw(grid: Grid, reach: ArrayLike<number>, steps: readonly number[], wanted?: Int32Array): Run[][] {
  // To the nearest tile with a line, and to where the nearest line reaches.
  const start = grid.distances(reach), left = grid.distances(reach, true), on = new Uint8Array(grid.size);
  if (wanted) for (let i = 0; i < left.length; i++) if (wanted[i]! > left[i]!) left[i] = wanted[i]!;
  const runs = (travelled: number, toCome: number) => {
    for (let i = 0; i < on.length; i++) on[i] = start[i]! <= travelled && left[i]! <= toCome ? 1 : 0;
    return grid.runs(on);
  };
  let travelled = 0, toCome = steps.reduce((a, b) => a + b, 0);
  return [runs(0, toCome), ...steps.map((s) => { travelled += s; toCome -= s; return runs(travelled, toCome); })];
}
