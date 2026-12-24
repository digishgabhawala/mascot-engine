import * as THREE from 'three';
import type { HandShape } from '../../engine/kit.ts';
import { blend, egg, solid, type Field } from '../../shapes/index.ts';
import { ease, loft, type OnForm, type P3 } from './form.ts';
import { H } from './size.ts';

/**
 * Left hand hanging: fingers down (-Y), palm towards the body (-X), thumb forward (+Z).
 * Four fingers and a thumb, thick enough that their outlines do not swallow them.
 */
interface Finger { z: number; y: number; parts: readonly [number, number, number]; r: number }
const FINGERS: readonly Finger[] = [
  { z: 0.0182, y: -0.0480, parts: [0.0198, 0.0134, 0.0092], r: 0.0082 },
  { z: 0.0061, y: -0.0515, parts: [0.0212, 0.0142, 0.0094], r: 0.0084 },
  { z: -0.0060, y: -0.0500, parts: [0.0194, 0.0132, 0.0090], r: 0.0081 },
  { z: -0.0174, y: -0.0450, parts: [0.0156, 0.0108, 0.0080], r: 0.0073 },
];

interface Grip {
  /** Bend at the three joints of each finger, in degrees. */
  curl: readonly (readonly [number, number, number])[];
  /** Lean of each finger towards the thumb, in degrees, and how much it grows from joint to joint. */
  lean: readonly [number, number, number, number];
  sweep?: number;
  thumb: readonly P3[];
  thumbR?: readonly number[];
  /** Length and thickness of single fingers. */
  long?: readonly [number, number, number, number];
  thick?: readonly [number, number, number, number];
  /** The hand is closed: fingers a little thicker and wider apart, like stacked bars. */
  closed?: boolean;
  /** Pen lines between neighbouring fingers: where they start and end, 0 = back of the hand, 1 = finger tip. */
  lines: readonly (readonly [number, number] | null)[];
}

const FIST: Grip['curl'] = [[78, 98, 62], [80, 99, 62], [82, 99, 62], [84, 98, 62]];
const CLOSED = [[0.24, 1], [0.24, 1], [0.24, 1]] as const;
const SHAPES: Record<HandShape, Grip> = {
  // Loose, not limp: each finger curls a little more than the one before, and the tips drift together.
  relaxed: {
    curl: [[4, 14, 10], [11, 19, 13], [17, 24, 15], [22, 28, 17]], lean: [-3, 1, 5, 9], sweep: 2.5, lines: [[0.50, 0.97], [0.44, 0.97], [0.46, 0.96]],
    thumb: [[-0.001, -0.010, 0.0125], [-0.0045, -0.026, 0.0265], [-0.0090, -0.042, 0.0325], [-0.0130, -0.055, 0.0325]],
  },
  // Offering: fingers fanned, tips bent back a touch at the first and curling in towards the little one.
  open: {
    curl: [[0, 4, 3], [3, 6, 5], [7, 8, 6], [11, 10, 8]], lean: [15, 4, -7, -20], long: [1.06, 1.06, 1.06, 1.12, ], lines: [[0.40, 0.66], [0.38, 0.66], [0.40, 0.68]],
    thumb: [[-0.001, -0.008, 0.0115], [-0.003, -0.020, 0.0300], [-0.004, -0.028, 0.0450], [-0.002, -0.034, 0.0570]],
  },
  fist: {
    curl: FIST, lean: [0, 0, 0, 0], closed: true, lines: CLOSED,
    thumb: [[-0.004, -0.012, 0.0165], [-0.018, -0.030, 0.0275], [-0.0325, -0.046, 0.0200], [-0.0370, -0.053, 0.0050]],
  },
  point: {
    curl: [[1, 3, 2], FIST[1]!, FIST[2]!, FIST[3]!], lean: [2, 0, 0, 0], long: [1.38, 1, 1, 1], thick: [1.10, 1, 1, 1], closed: true, lines: [null, CLOSED[1], CLOSED[2]],
    thumb: [[-0.004, -0.012, 0.0165], [-0.018, -0.029, 0.0260], [-0.0320, -0.046, 0.0160], [-0.0360, -0.052, 0.0010]],
  },
  grip: {
    curl: [[60, 76, 48], [63, 78, 50], [66, 80, 50], [69, 82, 50]], lean: [0, 0, 0, 0], closed: true, lines: CLOSED,
    thumb: [[-0.004, -0.010, 0.0165], [-0.020, -0.023, 0.0300], [-0.0345, -0.037, 0.0290], [-0.0400, -0.047, 0.0220]],
  },
  thumbsUp: {
    curl: FIST, lean: [0, 0, 0, 0], closed: true, lines: CLOSED,
    thumb: [[-0.003, -0.016, 0.0140], [-0.0070, -0.0240, 0.0350], [-0.0080, -0.0225, 0.0530], [-0.0050, -0.0165, 0.0680]], thumbR: [0.0115, 0.0106, 0.0102, 0.0094],
  },
};
const WIDER = 1.10;

function fingerPath(f: Finger, i: number, grip: Grip): P3[] {
  const rad = Math.PI / 180, long = grip.long?.[i] ?? 1, z = f.z * (grip.closed ? WIDER : 1);
  let at: P3 = [grip.closed ? 0.0025 : 0.0015, f.y, z];
  const points: P3[] = [[0.001, -0.026, z * 0.80], at];
  let bend = 0;
  grip.curl[i]!.forEach((a, k) => {
    bend += a * rad;
    const lean = (grip.lean[i]! + (grip.sweep ?? 0) * k * (i + 1)) * rad;
    const l = f.parts[k]! * long, straight = Math.cos(bend) * l;
    at = [at[0] - Math.sin(bend) * l, at[1] - straight * Math.cos(lean), at[2] + (Math.abs(straight) + 0.25 * l) * Math.sin(lean)];
    points.push(at);
  });
  return points;
}

/** A smooth round finger along a curve. Unlike a chain of blended sticks it has no swellings at the joints. */
function worm(points: readonly P3[], radii: readonly number[], steps = 14): Field {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, 'centripetal');
  const radius = (t: number) => { const u = t * (radii.length - 1), k = Math.min(radii.length - 2, Math.floor(u)); return radii[k]! + (radii[k + 1]! - radii[k]!) * (u - k); };
  const at = Array.from({ length: steps + 1 }, (_, i) => curve.getPoint(i / steps)), r = at.map((_, i) => radius(i / steps));
  return (x, y, z) => {
    let best = Infinity;
    for (let i = 0; i < steps; i++) {
      const a = at[i]!, b = at[i + 1]!, bx = b.x - a.x, by = b.y - a.y, bz = b.z - a.z, px = x - a.x, py = y - a.y, pz = z - a.z;
      const t = Math.max(0, Math.min(1, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)));
      best = Math.min(best, Math.hypot(px - bx * t, py - by * t, pz - bz * t) - (r[i]! + (r[i + 1]! - r[i]!) * t));
    }
    return best;
  };
}

/** Palm, in one piece with the wrist so the arm runs into it without a step. */
const palm = (closed: boolean): Field => {
  const k = closed ? 1.07 : 1, slice = (y: number, w: number, front: number, back: number, n = 2.3) => ({ y, w, front: front * k, back: back * k, n });
  return blend(0.012,
    loft([
      slice(0.0160, 0.0165, 0.0168, -0.0168, 2), slice(0.0040, 0.0160, 0.0168, -0.0166, 2.05), slice(-0.0080, 0.0152, 0.0186, -0.0178),
      slice(-0.0220, 0.0146, 0.0222, -0.0206), slice(-0.0360, 0.0140, 0.0250, -0.0236, 2.5), slice(-0.0470, closed ? 0.0145 : 0.0122, 0.0258, -0.0240, 2.6),
      slice(-0.0550, closed ? 0.0125 : 0.0092, 0.0236, -0.0215, 2.5), slice(-0.0600, 0.0055, 0.0170, -0.0150, 2.3),
    ]),
    egg([-0.004, -0.021, 0.0130], [0.0110, 0.0175, 0.0115]));
};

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
  const fingers = FINGERS.map((f, i) => { const r = f.r * (grip.closed ? 1.05 : 1) * (grip.thick?.[i] ?? 1); return worm(paths[i]!, [r, r * 1.03, r, r * 0.96, r * 0.86]); });
  const thumb = worm(grip.thumb, grip.thumbR ?? [0.0108, 0.0101, 0.0094, 0.0082]);
  const parts = [...fingers.map((f) => blend(grip.closed ? 0.004 : 0.007, base, f)), blend(0.010, base, thumb)];
  const geometry = solid(parts, { min: [-0.068, -0.140, -0.060], max: [0.03, 0.022, 0.090], cell: 0.0017 });
  softLight(geometry, blend(0.022, base, ...fingers, thumb));
  geometry.scale(H, H, H);
  const outside: Field = (x, y, z) => Math.min(...parts.slice(0, 4).map((p) => p(x, y, z)));
  const lines = grip.lines.flatMap((range, i) => (range ? [groove(outside, paths[i]!, paths[i + 1]!, range)] : [])).filter((l) => l.length > 3);
  const form = { geometry, lines };
  cache.set(shape, form);
  return form;
}

/** Lights the hand as one soft form, so that no crumbs of shadow collect between the fingers. */
function softLight(geometry: THREE.BufferGeometry, form: Field): void {
  const at = geometry.getAttribute('position'), normal = geometry.getAttribute('normal'), n = new THREE.Vector3(), own = new THREE.Vector3(), e = 0.004;
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i), y = at.getY(i), z = at.getZ(i);
    n.set(form(x + e, y, z) - form(x - e, y, z), form(x, y + e, z) - form(x, y - e, z), form(x, y, z + e) - form(x, y, z - e)).normalize();
    // At the wrist it is lit like the arm it grows out of.
    own.fromBufferAttribute(normal, i).lerp(n, ease(y, -0.004, -0.032)).normalize();
    normal.setXYZ(i, own.x, own.y, own.z);
  }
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
