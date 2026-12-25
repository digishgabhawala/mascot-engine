import * as THREE from 'three';
import { lineScale, type HandShape } from '../../engine/kit.ts';
import { blend, egg, solid, type Field } from '../../shapes/index.ts';
import { ease, loft, through, type OnForm, type P3 } from './form.ts';
import { H } from './size.ts';

/**
 * Left hand hanging: fingers down (-Y), palm towards the body (-X), thumb forward (+Z).
 *
 * The palm is one solid that runs into the wrist. Each finger is a part of its own, so the engine
 * draws an unbroken line where it lies on the palm or on its neighbour; the line fades out towards
 * the knuckle, where the finger grows out of the hand.
 */
interface Finger { z: number; y: number; parts: readonly [number, number, number]; r: number }
const FINGERS: readonly Finger[] = [
  { z: 0.0182, y: -0.0480, parts: [0.0205, 0.0138, 0.0092], r: 0.0082 },
  { z: 0.0061, y: -0.0510, parts: [0.0218, 0.0148, 0.0094], r: 0.0084 },
  { z: -0.0060, y: -0.0490, parts: [0.0200, 0.0136, 0.0090], r: 0.0081 },
  { z: -0.0174, y: -0.0435, parts: [0.0160, 0.0110, 0.0080], r: 0.0073 },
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
  /** Where the line round a finger begins and where it reaches full width, 0 = palm, 1 = tip. */
  parting?: readonly [number, number];
  /** Little marks over these knuckles on the back of the hand. */
  knuckles?: readonly number[];
  /** Fingers with a short dash across the middle joint, where the skin is stretched. */
  dashes?: readonly number[];
  /** The open palm shows the line round the ball of the thumb. */
  crease?: boolean;
  /** A dash over the thumb's joint, on the side that looks this way. */
  thumbDash?: P3;
}

const FIST: Grip['curl'] = [[66, 104, 60], [68, 105, 60], [72, 104, 60], [77, 102, 60]];
const SHAPES: Record<HandShape, Grip> = {
  // Loose, not limp: each finger curls a little more than the one before, and the tips drift together.
  relaxed: {
    curl: [[6, 16, 12], [13, 22, 15], [19, 27, 17], [25, 31, 19]], lean: [-3, 1, 5, 9], sweep: 2.5, parting: [0.50, 0.74],
    thumb: [[-0.001, -0.010, 0.0125], [-0.0050, -0.026, 0.0275], [-0.0100, -0.042, 0.0330], [-0.0150, -0.056, 0.0315]],
    crease: true,
  },
  // Offering: fingers fanned, tips bent back a touch at the first and curling in towards the little one.
  open: {
    curl: [[-2, 4, 3], [3, 7, 5], [8, 10, 7], [14, 14, 10]], lean: [14, 4, -6, -18], long: [1.08, 1.08, 1.08, 1.14], parting: [0.48, 0.62],
    thumb: [[-0.001, -0.008, 0.0115], [-0.003, -0.020, 0.0300], [-0.004, -0.029, 0.0450], [-0.001, -0.037, 0.0565]],
    crease: true,
  },
  // Palm up under something round: the fingers rise round it, the thumb stands beside it.
  cup: {
    curl: [[14, 24, 18], [16, 26, 20], [19, 28, 21], [23, 30, 22]], lean: [8, 2, -4, -11], long: [1.06, 1.06, 1.06, 1.12], parting: [0.48, 0.62],
    thumb: [[-0.002, -0.008, 0.0120], [-0.0090, -0.0190, 0.0290], [-0.0180, -0.0280, 0.0400], [-0.0290, -0.0360, 0.0450]],
    crease: true,
  },
  fist: {
    curl: FIST, lean: [0, 0, 0, 0], closed: true, knuckles: [1], dashes: [0, 1, 2], thumbDash: [-1, 0, 0.35],
    thumb: [[-0.004, -0.012, 0.0165], [-0.0180, -0.0300, 0.0275], [-0.0330, -0.0480, 0.0195], [-0.0360, -0.0560, 0.0040]],
  },
  // The first finger slim and a little raised; the others fold in steps, looser than in a fist.
  point: {
    curl: [[-5, 4, 3], [50, 106, 58], [58, 104, 58], [66, 101, 56]], lean: [2, 0, 0, 0], long: [1.42, 1, 1, 1], thick: [1.02, 1, 1, 1], closed: true, knuckles: [1], thumbDash: [-1, 0, 0.35],
    thumb: [[-0.004, -0.012, 0.0165], [-0.0170, -0.0300, 0.0275], [-0.0290, -0.0480, 0.0225], [-0.0320, -0.0620, 0.0120]],
  },
  grip: {
    curl: [[54, 78, 48], [57, 80, 50], [61, 82, 50], [66, 83, 50]], lean: [0, 0, 0, 0], closed: true, knuckles: [1], thumbDash: [-1, 0, 0.35],
    thumb: [[-0.004, -0.010, 0.0165], [-0.0200, -0.0230, 0.0300], [-0.0350, -0.0370, 0.0285], [-0.0410, -0.0480, 0.0205]],
  },
  thumbsUp: {
    curl: FIST, lean: [0, 0, 0, 0], closed: true, dashes: [0, 1, 2], thumbDash: [-0.4, -1, 0],
    thumb: [[-0.003, -0.016, 0.0140], [-0.0070, -0.0240, 0.0350], [-0.0080, -0.0225, 0.0530], [-0.0050, -0.0165, 0.0680]], thumbR: [0.0115, 0.0110, 0.0100, 0.0100, 0.0108, 0.0086],
  },
};
const WIDER = 1.10;

function fingerPath(f: Finger, i: number, grip: Grip): P3[] {
  const rad = Math.PI / 180, long = grip.long?.[i] ?? 1, z = f.z * (grip.closed ? WIDER : 1);
  let at: P3 = [grip.closed ? 0.0064 : 0.0015, f.y, z];
  const points: P3[] = [[grip.closed ? 0.0036 : 0.001, -0.022, z * 0.70], at];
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

/** Straight between the joints and round at them, as bones are. */
function bones(points: readonly P3[], round = 0.30): THREE.CatmullRomCurve3 {
  const p = points.map((q) => new THREE.Vector3(...q));
  const path = p.flatMap((q, i) => {
    const before = p[i - 1], after = p[i + 1];
    if (!before || !after) return [q];
    const a = q.clone().lerp(before, round), b = q.clone().lerp(after, round);
    return [a, q.clone().multiplyScalar(2).add(a).add(b).divideScalar(4), b];
  });
  return new THREE.CatmullRomCurve3(path, false, 'centripetal');
}

interface Digit { geometry: THREE.BufferGeometry; field: Field; curve: THREE.Curve<THREE.Vector3>; thick: (t: number) => number }

/** A finger along a curve, with a round tip. Its seam grows from nothing at `parting[0]` to full at `parting[1]`. */
function digit(points: readonly P3[], radii: readonly number[], [from, full]: readonly [number, number]): Digit {
  const curve = bones(points), thick = through(radii.map((r, i) => [i / (radii.length - 1), r] as const));
  curve.arcLengthDivisions = 120;
  const steps = 34, round = 14, cap = 5, end = thick(1);
  const position: number[] = [], normal: number[] = [], scale: number[] = [], index: number[] = [];
  let up = new THREE.Vector3(0, 0, 1);
  for (let i = 0; i <= steps + cap; i++) {
    const t = Math.min(1, i / steps), over = Math.max(0, i - steps) / cap, a = over * Math.PI * 0.5;
    const along = curve.getTangentAt(t), at = curve.getPointAt(t).addScaledVector(along, Math.sin(a) * end), r = Math.max(1e-5, thick(t) * Math.cos(a));
    up = up.clone().addScaledVector(along, -up.dot(along)).normalize(); // carried along, so the tube never twists
    const side = along.clone().cross(up);
    for (let j = 0; j < round; j++) {
      const b = (j / round) * Math.PI * 2, out = up.clone().multiplyScalar(Math.cos(b)).addScaledVector(side, Math.sin(b));
      position.push(at.x + out.x * r, at.y + out.y * r, at.z + out.z * r);
      out.multiplyScalar(Math.cos(a)).addScaledVector(along, Math.sin(a));
      normal.push(out.x, out.y, out.z);
      scale.push(ease(t, from, full));
      if (i < steps + cap) { const q = i * round + j, n = i * round + ((j + 1) % round); index.push(q, n, q + round, n, n + round, q + round); }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geometry.setAttribute('lineScale', new THREE.Float32BufferAttribute(scale, 1));
  geometry.setIndex(index);
  const n = 12, at = Array.from({ length: n + 1 }, (_, i) => curve.getPointAt(i / n)), r = at.map((_, i) => thick(i / n));
  const field: Field = (x, y, z) => {
    let best = Infinity;
    for (let i = 0; i < n; i++) {
      const a = at[i]!, b = at[i + 1]!, bx = b.x - a.x, by = b.y - a.y, bz = b.z - a.z, px = x - a.x, py = y - a.y, pz = z - a.z;
      const t = Math.max(0, Math.min(1, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)));
      best = Math.min(best, Math.hypot(px - bx * t, py - by * t, pz - bz * t) - (r[i]! + (r[i + 1]! - r[i]!) * t));
    }
    return best;
  };
  return { geometry, field, curve, thick };
}

/** Palm, in one piece with the wrist so the arm runs into it without a step. */
const palm = (closed: boolean): Field => {
  const k = closed ? 1.07 : 1, slice = (y: number, w: number, front: number, back: number, n = 2.3) => ({ y, w, front: front * k, back: back * k, n });
  return blend(0.012,
    loft([
      // The top is a ball about the wrist joint, like the end of the arm, so no edge shows when the wrist bends.
      ...[0.0158, 0.0140, 0.0110, 0.0070, 0.0030].map((y) => { const r = Math.sqrt(0.0162 ** 2 - y * y) / k; return slice(y, r, r, -r, 2); }), slice(-0.0080, 0.0152, 0.0182, -0.0176, 2.1),
      slice(-0.0220, 0.0146, 0.0222, -0.0206), slice(-0.0360, 0.0138, 0.0246, -0.0230, 2.5),
      ...(closed ? [slice(-0.0450, 0.0125, 0.0240, -0.0205, 2.5), slice(-0.0510, 0.0070, 0.0190, -0.0150, 2.3)]
        : [slice(-0.0470, 0.0118, 0.0256, -0.0234, 2.6), slice(-0.0540, 0.0088, 0.0234, -0.0203, 2.5), slice(-0.0590, 0.0050, 0.0165, -0.0135, 2.3)]),
    ]),
    egg([-0.004, -0.021, 0.0130], [0.0110, 0.0175, 0.0115]));
};

/** A pen mark, in the same space as the parts. `on`: the palm, or the number of the finger; 4 is the thumb. */
export interface Mark { line: OnForm[]; on: 'palm' | number; width: number; taper: readonly [number, number] }
export interface HandForm {
  palm: THREE.BufferGeometry;
  /** Four fingers and the thumb. */
  digits: THREE.BufferGeometry[];
  marks: Mark[];
}
/** Fingers are thin, so their outline is too: this share of the arm's. It changes over the back of the hand. */
export const FINGER_LINE = 0.76;

const cache = new Map<HandShape, HandForm>();
export function handShape(shape: HandShape): HandForm {
  const known = cache.get(shape);
  if (known) return known;
  const grip = SHAPES[shape], base = palm(!!grip.closed), parting = grip.parting ?? [0.24, 0.56];
  const digits = [
    ...FINGERS.map((f, i) => { const r = f.r * (grip.closed ? 1.05 : 1) * (grip.thick?.[i] ?? 1); return digit(fingerPath(f, i, grip), [r * 0.55, r * 1.03, r, r * 0.95, r * 0.86], parting); }),
    // Broad at the ball, a waist at the joint, a full pad, and a tip that narrows.
    digit(grip.thumb, grip.thumbR ?? [0.0084, 0.0108, 0.0101, 0.0097, 0.0108, 0.0084], [0.30, 0.60]),
  ];
  const body = solid(base, { min: [-0.045, -0.075, -0.045], max: [0.03, 0.022, 0.045], cell: 0.0018 });
  const whole = blend(0.020, base, ...digits.map((d) => d.field));
  softLight(body, whole, 1);
  // Fingers keep something of their own roundness, so each has a shaded lower side, as pencilled fingers do.
  for (const { geometry } of digits) softLight(geometry, whole, 0.50);
  lineScale(body, (at) => 1 + (FINGER_LINE - 1) * ease(at.y, -0.006, -0.030));
  for (const g of [body, ...digits.map((d) => d.geometry)]) g.scale(H, H, H);
  const marks: Mark[] = [
    ...(grip.knuckles ?? []).map((i): Mark => ({ line: knuckle(base, FINGERS[i]!), on: 'palm', width: 0.0030, taper: [0.45, 0.45] })),
    ...(grip.dashes ?? []).map((i): Mark => ({ line: dash(digits[i]!, 0.50, [1, 0, 0], [-0.62, 0.62]), on: i, width: 0.0024, taper: [0.40, 0.50] })),
    ...(grip.thumbDash ? [{ line: dash(digits[4]!, 0.64, grip.thumbDash, [-0.55, 0.62]), on: 4, width: 0.0026, taper: [0.35, 0.50] } as Mark] : []),
    ...(grip.crease ? [{ line: crease(base), on: 'palm', width: 0.0036, taper: [0.15, 0.65] } as Mark] : []),
  ];
  const form = { palm: body, digits: digits.map((d) => d.geometry), marks };
  cache.set(shape, form);
  return form;
}

/** Lights the hand as one soft form, so that no crumbs of shadow collect between the fingers. `share`: how much of the light follows that form, the rest the part itself. */
function softLight(geometry: THREE.BufferGeometry, form: Field, share: number): void {
  const at = geometry.getAttribute('position'), normal = geometry.getAttribute('normal'), n = new THREE.Vector3(), own = new THREE.Vector3(), e = 0.004;
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i), y = at.getY(i), z = at.getZ(i);
    n.set(form(x + e, y, z) - form(x - e, y, z), form(x, y + e, z) - form(x, y - e, z), form(x, y, z + e) - form(x, y, z - e)).normalize();
    // At the wrist it is lit like the arm it grows out of.
    own.fromBufferAttribute(normal, i).lerp(n, share * ease(y, -0.004, -0.032)).normalize();
    normal.setXYZ(i, own.x, own.y, own.z);
  }
}

/** A short curved mark over a knuckle, on the back of the hand. */
function knuckle(base: Field, f: Finger): OnForm[] {
  const out = new THREE.Vector3(1, 0, 0);
  return Array.from({ length: 9 }, (_, i) => {
    const u = i / 4 - 1, p = new THREE.Vector3(0.03, f.y + 0.0100 + 0.0020 * u * u, f.z * WIDER * 0.92 + u * 0.0052);
    for (let k = 0; k < 40; k++) p.addScaledVector(out, -base(p.x, p.y, p.z) * 0.7);
    return { at: p.addScaledVector(out, 0.0004).multiplyScalar(H), normal: out };
  });
}

/** The line round the ball of the thumb, pressed into the palm. Its points are seen from the palm: [y, z]. */
const CREASE = [[-0.0420, 0.0225], [-0.0405, 0.0110], [-0.0330, 0.0010], [-0.0200, -0.0035], [-0.0050, -0.0020]] as const;
function crease(base: Field): OnForm[] {
  const path = new THREE.CatmullRomCurve3(CREASE.map(([y, z]) => new THREE.Vector3(-0.03, y, z)), false, 'centripetal'), e = 0.002;
  return path.getPoints(22).map((p) => {
    for (let k = 0; k < 40; k++) p.x += base(p.x, p.y, p.z) * 0.7;
    const normal = new THREE.Vector3(base(p.x + e, p.y, p.z) - base(p.x - e, p.y, p.z), base(p.x, p.y + e, p.z) - base(p.x, p.y - e, p.z), base(p.x, p.y, p.z + e) - base(p.x, p.y, p.z - e)).normalize();
    return { at: p.addScaledVector(normal, 0.0004).multiplyScalar(H), normal };
  });
}

/** A short dash across a finger or the thumb, on the side that looks towards `face`, from one share of its half width to another. */
function dash({ curve, thick }: Digit, at: number, face: P3, [from, to]: readonly [number, number]): OnForm[] {
  const middle = curve.getPointAt(at), along = curve.getTangentAt(at), r = thick(at), back = new THREE.Vector3(...face);
  // A finger that curls takes its back with it.
  if (face[0] === 1) back.set(-along.y, along.x, 0);
  back.addScaledVector(along, -back.dot(along)).normalize();
  const side = along.clone().cross(back);
  return Array.from({ length: 9 }, (_, i) => {
    const s = from + ((to - from) * i) / 8, normal = back.clone().multiplyScalar(Math.sqrt(1 - s * s)).addScaledVector(side, s);
    return { at: middle.clone().addScaledVector(normal, r + 0.0004).addScaledVector(along, 0.0012 * (1 - 4 * (i / 8 - 0.5) ** 2)).multiplyScalar(H), normal };
  });
}

/** Middle of the closed fist, where a held thing goes. */
export const GRIP: P3 = [-0.0150, -0.0495, 0];
