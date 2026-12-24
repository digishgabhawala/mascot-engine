import * as THREE from 'three';
import type { HandShape } from '../../engine/kit.ts';
import { blend, chain, egg, solid, stick, type Field } from '../../shapes/index.ts';
import type { OnForm, P3 } from './form.ts';
import { H } from './size.ts';

/**
 * Left hand hanging: fingers down (-Y), palm towards the body (-X), thumb forward (+Z).
 * Four fingers and a thumb, thick enough that their outlines do not swallow them.
 */
interface Finger { z: number; y: number; parts: readonly [number, number, number]; r: number }
const FINGERS: readonly Finger[] = [
  { z: 0.0178, y: -0.0490, parts: [0.0192, 0.0130, 0.0090], r: 0.0076 },
  { z: 0.0059, y: -0.0525, parts: [0.0202, 0.0138, 0.0092], r: 0.0078 },
  { z: -0.0059, y: -0.0510, parts: [0.0180, 0.0124, 0.0085], r: 0.0076 },
  { z: -0.0172, y: -0.0460, parts: [0.0146, 0.0102, 0.0075], r: 0.0069 },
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
  /** The hand is closed: fingers a little thicker and wider apart, like stacked bars. */
  closed?: boolean;
  /** Pen lines between neighbouring fingers: where they start and end, 0 = back of the hand, 1 = finger tip. */
  lines?: readonly (readonly [number, number] | null)[];
}

const FIST: Grip['curl'] = [[80, 96, 60], [80, 97, 60], [80, 97, 60], [80, 97, 60]];
const SHAPES: Record<HandShape, Grip> = {
  relaxed: {
    curl: [[8, 14, 10], [15, 20, 14], [20, 25, 16], [25, 30, 18]], fan: 1.0, lines: [[0.42, 0.97], [0.36, 0.97], [0.40, 0.97]],
    thumb: [[-0.001, -0.012, 0.0135], [-0.0050, -0.030, 0.0275], [-0.0095, -0.045, 0.0325], [-0.0125, -0.056, 0.0330]],
  },
  open: {
    curl: [[1, 3, 3], [0, 3, 3], [1, 3, 3], [3, 4, 4]], fan: 14, lines: [[0.36, 0.74], [0.34, 0.74], [0.36, 0.74]],
    thumb: [[-0.001, -0.010, 0.0120], [-0.003, -0.022, 0.0300], [-0.004, -0.031, 0.0440], [-0.004, -0.039, 0.0530]],
  },
  fist: {
    curl: FIST, fan: 0, closed: true, lines: [[0.20, 1], [0.20, 1], [0.20, 1]],
    thumb: [[-0.004, -0.014, 0.0175], [-0.018, -0.031, 0.0270], [-0.0320, -0.047, 0.0190], [-0.0355, -0.053, 0.0060]],
  },
  point: {
    curl: [[2, 4, 3], FIST[1]!, FIST[2]!, FIST[3]!], fan: 0, reach: 1.45, closed: true, lines: [null, [0.20, 1], [0.20, 1]],
    thumb: [[-0.004, -0.014, 0.0175], [-0.018, -0.031, 0.0255], [-0.0315, -0.047, 0.0150], [-0.0350, -0.052, 0.0020]],
  },
  grip: {
    curl: [[62, 74, 46], [64, 76, 48], [66, 78, 48], [68, 80, 48]], fan: 0, closed: true, lines: [[0.20, 1], [0.20, 1], [0.20, 1]],
    thumb: [[-0.004, -0.012, 0.0175], [-0.020, -0.024, 0.0300], [-0.0340, -0.038, 0.0290], [-0.0395, -0.047, 0.0230]],
  },
  thumbsUp: {
    curl: FIST, fan: 0, closed: true, lines: [[0.20, 1], [0.20, 1], [0.20, 1]],
    thumb: [[-0.003, -0.018, 0.0140], [-0.0075, -0.0245, 0.0350], [-0.0085, -0.0235, 0.0530], [-0.0065, -0.0200, 0.0670]], thumbR: [0.0110, 0.0104, 0.0098, 0.0092],
  },
};
const WIDER = 1.13;

function fingerPath(f: Finger, i: number, grip: Grip): P3[] {
  const rad = Math.PI / 180, long = i === 0 ? grip.reach ?? 1 : 1, spread = grip.closed ? WIDER : 1;
  const lean = (1.5 - i) * grip.fan * rad, z = f.z * spread;
  let at: P3 = [0.0015, f.y, z];
  const points: P3[] = [[0.001, -0.026, z * 0.76], at];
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
  stick([0, 0.012, 0], [0, -0.012, 0.0005], 0.0146, 0.0142),
  egg([0, -0.030, 0.001], [0.0125, 0.030, closed ? 0.0260 : 0.0240]),
  egg([closed ? 0.0005 : 0, -0.045, 0], [closed ? 0.0130 : 0.0110, 0.0135, closed ? 0.0265 : 0.0232]),
  egg([-0.003, -0.022, 0.0125], [0.0100, 0.0180, 0.0120]));

export interface HandForm {
  geometry: THREE.BufferGeometry;
  /** Pen lines between the fingers, in the same space. */
  lines: OnForm[][];
}

const cache = new Map<HandShape, HandForm>();
export function handShape(shape: HandShape): HandForm {
  const known = cache.get(shape);
  if (known) return known;
  const grip = SHAPES[shape], base = palm(!!grip.closed);
  const paths = FINGERS.map((f, i) => fingerPath(f, i, grip));
  const parts = [
    ...FINGERS.map((f, i) => {
      const r = f.r * (grip.closed ? 1.08 : 1);
      return blend(0.005, base, chain(paths[i]!, [r, r, r, r * 0.97, r * 0.90], 0.002));
    }),
    blend(0.007, base, chain(grip.thumb, grip.thumbR ?? [0.0100, 0.0092, 0.0086, 0.0074], 0.003)),
  ];
  const geometry = solid(parts, { min: [-0.066, -0.132, -0.056], max: [0.03, 0.03, 0.086], cell: 0.0017 }).scale(H, H, H);
  const fingers: Field = (x, y, z) => Math.min(...parts.slice(0, 4).map((p) => p(x, y, z)));
  const lines = (grip.lines ?? []).flatMap((range, i) => (range ? [groove(fingers, paths[i]!, paths[i + 1]!, range)] : [])).filter((l) => l.length > 3);
  const form = { geometry, lines };
  cache.set(shape, form);
  return form;
}

/** Follows the groove between two fingers: from outside, straight in to the surface. */
function groove(field: Field, a: readonly P3[], b: readonly P3[], [from, to]: readonly [number, number]): OnForm[] {
  const middle = new THREE.CatmullRomCurve3(a.map((p, k) => new THREE.Vector3(...p).add(new THREE.Vector3(...b[k]!)).multiplyScalar(0.5)), false, 'centripetal');
  /** From `core` + 0.02 inwards to the skin; null where there is only air. */
  const land = (core: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 | null => {
    const p = core.clone().addScaledVector(out, 0.02);
    let d = 1;
    for (let k = 0; k < 90 && d > 0.0001 && p.clone().sub(core).dot(out) > -0.004; k++) { d = field(p.x, p.y, p.z); p.addScaledVector(out, -d * 0.6); }
    return d > 0.0006 ? null : p;
  };
  const line: OnForm[] = [], steps = 48;
  for (let i = 0; i <= steps; i++) {
    const t = Math.min(1, from + ((to - from) * i) / steps), along = middle.getTangentAt(t);
    const normal = new THREE.Vector3(-along.y, along.x, 0).normalize(); // away from the palm
    const at = land(middle.getPointAt(t), normal);
    if (at) line.push({ at, normal });
  }
  // Even out the small steps where one finger takes over from the other, and lie on the skin again.
  return line.map(({ at, normal }, i) => {
    const near = line.slice(Math.max(0, i - 5), i + 6);
    const even = near.reduce((sum, q) => sum.add(q.at), new THREE.Vector3()).divideScalar(near.length);
    return { at: (land(even, normal) ?? at).clone().addScaledVector(normal, 0.0005).multiplyScalar(H), normal };
  });
}

/** Middle of the closed fist, where a held thing goes. */
export const GRIP: P3 = [-0.0150, -0.0495, 0];
