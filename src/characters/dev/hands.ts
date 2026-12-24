import * as THREE from 'three';
import type { HandShape } from '../../engine/kit.ts';
import { blend, chain, egg, solid, stick, type Field } from '../../shapes/index.ts';
import { H } from './size.ts';
import type { P3 } from './form.ts';

/**
 * Left hand hanging: fingers down (-Y), palm towards the body (-X), thumb forward (+Z).
 * Four fingers and a thumb, thick enough that their outlines do not swallow them.
 */
interface Finger { z: number; y: number; parts: readonly [number, number, number]; r: number }
const FINGERS: readonly Finger[] = [
  { z: 0.0172, y: -0.0500, parts: [0.0175, 0.0120, 0.0085], r: 0.0066 },
  { z: 0.0058, y: -0.0535, parts: [0.0190, 0.0130, 0.0090], r: 0.0068 },
  { z: -0.0058, y: -0.0520, parts: [0.0178, 0.0122, 0.0085], r: 0.0066 },
  { z: -0.0168, y: -0.0470, parts: [0.0145, 0.0100, 0.0075], r: 0.0060 },
];

interface Grip {
  /** Bend at the three joints of each finger, in degrees. */
  curl: readonly (readonly [number, number, number])[];
  /** Fan between neighbouring fingers, in degrees. */
  fan: number;
  thumb: readonly P3[];
  thumbR?: readonly number[];
  /** Longer first finger for pointing. */
  reach?: number;
  /** How far the knuckles come round when the hand closes. */
  close?: number;
}

const FIST: Grip['curl'] = [[78, 96, 62], [80, 98, 62], [82, 98, 62], [84, 98, 62]];
const SHAPES: Record<HandShape, Grip> = {
  relaxed: {
    curl: [[10, 16, 12], [15, 20, 14], [19, 24, 16], [23, 28, 18]], fan: 1.5,
    thumb: [[-0.001, -0.012, 0.0135], [-0.0055, -0.030, 0.0265], [-0.0105, -0.046, 0.0300], [-0.0135, -0.056, 0.0290]],
  },
  open: {
    curl: [[1, 3, 3], [0, 3, 3], [1, 3, 3], [3, 4, 4]], fan: 10,
    thumb: [[-0.001, -0.010, 0.0120], [-0.003, -0.022, 0.0300], [-0.004, -0.031, 0.0440], [-0.004, -0.039, 0.0530]],
  },
  fist: { curl: FIST, fan: 0, thumb: [[-0.004, -0.014, 0.0155], [-0.017, -0.030, 0.0235], [-0.0275, -0.044, 0.0150], [-0.0300, -0.049, 0.0040]], close: 1 },
  point: { curl: [[2, 4, 3], FIST[1]!, FIST[2]!, FIST[3]!], fan: 0, reach: 1.4, thumb: [[-0.004, -0.014, 0.0155], [-0.017, -0.031, 0.0225], [-0.0270, -0.045, 0.0120], [-0.0290, -0.050, 0.0010]], close: 1 },
  grip: { curl: [[62, 76, 48], [64, 78, 50], [66, 80, 50], [68, 82, 50]], fan: 0, thumb: [[-0.004, -0.012, 0.0155], [-0.019, -0.024, 0.0265], [-0.0315, -0.038, 0.0250], [-0.0365, -0.047, 0.0190]], close: 1 },
  thumbsUp: { curl: FIST, fan: 0, thumb: [[-0.003, -0.018, 0.0140], [-0.0055, -0.0235, 0.0330], [-0.0060, -0.0225, 0.0490], [-0.0045, -0.0195, 0.0610]], thumbR: [0.0098, 0.0092, 0.0088, 0.0084], close: 1 },
};

function fingerPath(f: Finger, i: number, grip: Grip): P3[] {
  const rad = Math.PI / 180, long = i === 0 ? grip.reach ?? 1 : 1;
  const lean = (1.5 - i) * grip.fan * rad;
  let at: P3 = [0.0015, f.y, f.z];
  const points: P3[] = [[0.001, -0.026, f.z * 0.72], at];
  let bend = 0;
  grip.curl[i]!.forEach((a, k) => {
    bend += a * rad;
    const l = f.parts[k]! * long, straight = Math.cos(bend) * l;
    at = [at[0] - Math.sin(bend) * l, at[1] - straight * Math.cos(lean), at[2] + straight * Math.sin(lean)];
    points.push(at);
  });
  return points;
}

/** Palm, in one piece with the wrist so the arm runs into it without a step. */
const palm = (closed: boolean): Field => blend(0.014,
  stick([0, 0.012, 0], [0, -0.012, 0.0005], 0.0138, 0.0135),
  egg([0, -0.030, 0.001], [0.0120, 0.030, 0.0235]),
  egg([closed ? 0.0005 : 0, -0.045, 0], [closed ? 0.0125 : 0.0105, 0.0135, 0.0225]),
  egg([-0.003, -0.022, 0.0125], [0.0095, 0.0175, 0.0110]));

const cache = new Map<HandShape, THREE.BufferGeometry>();
export function handShape(shape: HandShape): THREE.BufferGeometry {
  const known = cache.get(shape);
  if (known) return known;
  const grip = SHAPES[shape], base = palm(!!grip.close);
  const fingers = FINGERS.map((f, i) => {
    const r = f.r * (grip.close ? 1.07 : 1);
    return blend(0.005, base, chain(fingerPath(f, i, grip), [r, r, r * 0.98, r * 0.95, r * 0.88], 0.002));
  });
  const thumb = blend(0.007, base, chain(grip.thumb, grip.thumbR ?? [0.0090, 0.0080, 0.0074, 0.0064], 0.003));
  const g = solid([...fingers, thumb], { min: [-0.062, -0.125, -0.052], max: [0.03, 0.03, 0.078], cell: 0.0017 }).scale(H, H, H);
  cache.set(shape, g);
  return g;
}

/** Middle of the closed fist, where a held thing goes. */
export const GRIP: P3 = [-0.0175, -0.0560, 0];
