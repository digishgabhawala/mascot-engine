import * as THREE from 'three';
import { lineScale, type HandShape } from '../../engine/kit.ts';
import { blend, egg, solid, stick, type Field } from '../../shapes/index.ts';
import { ease, loft, through, type OnForm, type P3 } from './form.ts';
import { H } from './size.ts';

/**
 * Left hand hanging: fingers down (-Y), palm towards the body (-X), thumb forward (+Z).
 *
 * The palm is one solid that runs into the wrist: narrow there, widest at the knuckles, which lie on
 * an arch, with the ball of the thumb on one side and the outer edge on the other. Each finger is a
 * part of its own, so the engine draws an unbroken line where it lies on the palm or on its
 * neighbour; the line fades out towards the knuckle, where the finger grows out of the hand.
 */
interface Finger {
  /** The knuckle it hinges on. */
  at: P3;
  /** Lengths of its three bones; the tip rounds off beyond the last. */
  bones: P3;
  /** Half its thickness at the knuckle, the two joints and the tip. */
  r: readonly [number, number, number, number];
}
const FINGERS: readonly Finger[] = [
  { at: [0.0010, -0.0440, 0.0180], bones: [0.0236, 0.0148, 0.0098], r: [0.0088, 0.0082, 0.0071, 0.0055] },
  { at: [0.0024, -0.0460, 0.0059], bones: [0.0262, 0.0168, 0.0104], r: [0.0089, 0.0084, 0.0073, 0.0057] },
  { at: [0.0018, -0.0440, -0.0062], bones: [0.0242, 0.0154, 0.0100], r: [0.0085, 0.0080, 0.0069, 0.0054] },
  { at: [-0.0002, -0.0388, -0.0174], bones: [0.0188, 0.0116, 0.0088], r: [0.0076, 0.0070, 0.0061, 0.0049] },
];
/** Half the thickness of the wrist. The end of the arm in `body.ts` has the same. */
export const WRIST = 0.0150;

type Four<T> = readonly [T, T, T, T];
interface Grip {
  /** Bend at the three joints of each finger, in degrees. */
  curl: Four<P3>;
  /** How far each finger leans towards the thumb, in degrees. */
  lean: Four<number>;
  /** How far the tip drifts towards the thumb as the finger curls, in degrees. */
  drift?: Four<number>;
  /** Root (at the wrist), knuckle, joint and tip of the thumb. */
  thumb: Four<P3>;
  thumbR?: Four<number>;
  /** Length of single fingers. */
  long?: Four<number>;
  /** The hand is closed: the fingers lie side by side like stacked bars, wider apart than the knuckles of a flat hand. */
  closed?: number;
  /** Where the line round a finger begins and where it reaches full width, 0 = knuckle, 1 = tip. */
  parting?: readonly [number, number];
  /** Fingers with a short dash across the middle joint, where the skin is stretched. */
  dashes?: readonly number[];
  /** The open palm shows the line round the ball of the thumb. */
  crease?: boolean;
  /** A dash over the thumb's joint, on the side that looks this way. */
  thumbDash?: P3;
}

const THUMB_R: Four<number> = [0.0112, 0.0102, 0.0095, 0.0072];
const FIST: Grip['curl'] = [[72, 100, 62], [76, 102, 62], [80, 102, 62], [84, 100, 62]];
const SHAPES: Record<HandShape, Grip> = {
  // Loose, not limp: each finger curls a little more than the one before, and the tips drift together.
  relaxed: {
    curl: [[10, 20, 12], [17, 25, 15], [23, 29, 17], [29, 32, 18]], lean: [2, 1, 0, -1], drift: [0, 5, 10, 16],
    thumb: [[-0.0030, -0.0090, 0.0100], [-0.0095, -0.0290, 0.0245], [-0.0145, -0.0480, 0.0290], [-0.0190, -0.0620, 0.0265]],
    crease: true,
  },
  // Offering: fingers fanned, tips bent back a touch at the first and curling in towards the little one.
  open: {
    curl: [[-2, 8, 5], [1, 9, 6], [5, 12, 8], [10, 16, 10]], lean: [11, 3, -6, -18],
    thumb: [[-0.0030, -0.0080, 0.0100], [-0.0060, -0.0225, 0.0290], [-0.0070, -0.0350, 0.0440], [-0.0040, -0.0450, 0.0545]],
    crease: true,
  },
  // Palm up under something round: the fingers rise round it, the thumb stands beside it.
  cup: {
    curl: [[16, 28, 18], [18, 30, 20], [22, 32, 22], [26, 34, 22]], lean: [7, 2, -4, -12], drift: [0, 2, 4, 8],
    thumb: [[-0.0030, -0.0080, 0.0100], [-0.0120, -0.0220, 0.0265], [-0.0230, -0.0320, 0.0370], [-0.0335, -0.0400, 0.0400]],
    crease: true,
  },
  fist: {
    curl: FIST, lean: [0, 0, 0, 0], closed: 1.28, parting: [0.02, 0.34], dashes: [0, 1, 2],
    thumb: [[-0.0040, -0.0100, 0.0120], [-0.0170, -0.0270, 0.0290], [-0.0330, -0.0430, 0.0230], [-0.0370, -0.0520, 0.0085]],
  },
  // The first finger straight; the others fold in steps, looser than in a fist.
  point: {
    curl: [[-3, 5, 4], [64, 102, 60], [72, 101, 60], [78, 99, 58]], lean: [1, 0, 0, 0], long: [1.14, 1, 1, 1], closed: 1.20, parting: [0.02, 0.34],
    thumb: [[-0.0040, -0.0100, 0.0120], [-0.0165, -0.0270, 0.0280], [-0.0300, -0.0440, 0.0225], [-0.0340, -0.0560, 0.0110]],
  },
  grip: {
    curl: [[40, 62, 60], [42, 64, 62], [46, 66, 62], [52, 68, 62]], lean: [0, 0, 0, 0], closed: 1.28,
    thumb: [[-0.0040, -0.0090, 0.0120], [-0.0200, -0.0230, 0.0290], [-0.0350, -0.0370, 0.0280], [-0.0420, -0.0490, 0.0200]],
  },
  // Three fingertips round a pen: it lies on the side of the middle finger and against the knuckle of the first; see `PEN`.
  pen: {
    curl: [[46, 40, 12], [54, 58, 26], [60, 74, 38], [64, 78, 42]], lean: [-3, 1, 2, 3], drift: [0, 5, 6, 8], closed: 1.06, parting: [0.10, 0.45],
    thumb: [[-0.0030, -0.0090, 0.0110], [-0.0120, -0.0270, 0.0300], [-0.0220, -0.0450, 0.0390], [-0.0315, -0.0590, 0.0372]],
  },
  thumbsUp: {
    curl: FIST, lean: [0, 0, 0, 0], closed: 1.28, parting: [0.02, 0.34], dashes: [0, 1, 2], thumbDash: [-0.4, -1, 0],
    thumb: [[-0.0030, -0.0130, 0.0120], [-0.0080, -0.0230, 0.0340], [-0.0085, -0.0225, 0.0540], [-0.0050, -0.0180, 0.0690]],
  },
};
const RAD = Math.PI / 180;

/** Root in the palm, knuckle, two joints and tip. A finger bends about hinges, so it stays in one plane however far it curls. */
function fingerPath(f: Finger, i: number, grip: Grip): P3[] {
  const long = grip.long?.[i] ?? 1, lean = grip.lean[i]! * RAD, drift = (grip.drift?.[i] ?? 0) * RAD, z = f.at[2] * (grip.closed ?? 1);
  let at: P3 = [f.at[0], f.at[1], z], bend = 0;
  const points: P3[] = [[0, f.at[1] * 0.45, z * 0.62], at];
  grip.curl[i]!.forEach((a, k) => {
    bend += a * RAD;
    const l = f.bones[k]! * long, down = Math.cos(bend) * l, in_ = Math.sin(bend) * l;
    at = [at[0] - in_ * Math.cos(drift), at[1] - down * Math.cos(lean), at[2] + down * Math.sin(lean) + in_ * Math.sin(drift)];
    points.push(at);
  });
  return points;
}

/** Straight between the joints and round at them, as bones are. */
function bones(points: readonly P3[], round = 0.26): THREE.CatmullRomCurve3 {
  const p = points.map((q) => new THREE.Vector3(...q));
  const path = p.flatMap((q, i) => {
    const before = p[i - 1], after = p[i + 1];
    if (!before || !after) return [q];
    const a = q.clone().lerp(before, round), b = q.clone().lerp(after, round);
    return [a, q.clone().multiplyScalar(2).add(a).add(b).divideScalar(4), b];
  });
  return new THREE.CatmullRomCurve3(path, false, 'centripetal');
}

interface Digit { geometry: THREE.BufferGeometry; /** For each point, how far from the knuckle (0) to the tip (1) it is. */ share: number[]; field: Field; curve: THREE.Curve<THREE.Vector3>; thick: (t: number) => number; joints: number[] }

/**
 * A finger along its bones. `radii`: half its thickness at every point. Between two joints it is a
 * little slimmer than at them, and beyond the last it runs out in a longish round tip. Its seam grows
 * from nothing at `from` to full at `full`, counted from the knuckle; on the side of the palm, where the
 * finger leaves the hand further out, `late` by so much.
 */
function digit(points: readonly P3[], radii: readonly number[], [from, full]: readonly [number, number], waist = 0.05, late = 0.26): Digit {
  const curve = bones(points);
  curve.arcLengthDivisions = 240;
  // Where along the curve each joint lies.
  const joints = points.map((q, i) => {
    if (i === 0 || i === points.length - 1) return i ? 1 : 0;
    const p = new THREE.Vector3(...q);
    let best = 0, near = Infinity;
    for (let k = 0; k <= 200; k++) { const d = curve.getPointAt(k / 200).distanceTo(p); if (d < near) { near = d; best = k / 200; } }
    return best;
  });
  const thick = through(radii.flatMap((r, i) => (i ? [[(joints[i - 1]! + joints[i]!) / 2, ((radii[i - 1]! + r) / 2) * (1 - (i > 1 ? waist : 0))] as const, [joints[i]!, r] as const] : [[0, r] as const])));
  const steps = 44, round = 18, cap = 7, end = thick(1), knuckle = joints[1]!;
  const position: number[] = [], normal: number[] = [], scale: number[] = [], share: number[] = [], index: number[] = [];
  let up = new THREE.Vector3(0, 0, 1);
  for (let i = 0; i <= steps + cap; i++) {
    const t = Math.min(1, i / steps), over = Math.max(0, i - steps) / cap, a = over * Math.PI * 0.5;
    const along = curve.getTangentAt(t), at = curve.getPointAt(t).addScaledVector(along, Math.sin(a) * end * 1.12), r = Math.max(1e-5, thick(t) * Math.cos(a) ** 0.92);
    up = up.clone().addScaledVector(along, -up.dot(along)).normalize(); // carried along, so the tube never twists
    const side = along.clone().cross(up);
    for (let j = 0; j < round; j++) {
      const b = (j / round) * Math.PI * 2, out = up.clone().multiplyScalar(Math.cos(b)).addScaledVector(side, Math.sin(b));
      const inner = Math.max(0, (out.x * along.y - out.y * along.x) / Math.max(0.2, Math.hypot(along.x, along.y))) * late;
      position.push(at.x + out.x * r, at.y + out.y * r, at.z + out.z * r);
      out.multiplyScalar(Math.cos(a)).addScaledVector(along, Math.sin(a));
      normal.push(out.x, out.y, out.z);
      share.push((t - knuckle) / (1 - knuckle));
      scale.push(ease(share.at(-1)!, from + inner, full + inner));
      if (i < steps + cap) { const q = i * round + j, n = i * round + ((j + 1) % round); index.push(q, n, q + round, n, n + round, q + round); }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geometry.setAttribute('lineScale', new THREE.Float32BufferAttribute(scale, 1));
  geometry.setIndex(index);
  const n = 14, at = Array.from({ length: n + 1 }, (_, i) => curve.getPointAt(i / n)), r = at.map((_, i) => thick(i / n));
  const field: Field = (x, y, z) => {
    let best = Infinity;
    for (let i = 0; i < n; i++) {
      const a = at[i]!, b = at[i + 1]!, bx = b.x - a.x, by = b.y - a.y, bz = b.z - a.z, px = x - a.x, py = y - a.y, pz = z - a.z;
      const t = Math.max(0, Math.min(1, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)));
      best = Math.min(best, Math.hypot(px - bx * t, py - by * t, pz - bz * t) - (r[i]! + (r[i + 1]! - r[i]!) * t));
    }
    return best;
  };
  return { geometry, share, field, curve, thick, joints };
}

/** How far down the knuckles lie, across the hand: highest up at the little finger. */
const ARCH = through([[-0.0260, 0.0355], [-0.0172, 0.0392], [-0.0062, 0.0444], [0.0058, 0.0462], [0.0178, 0.0444], [0.0260, 0.0420]]);

/** Palm, in one piece with the wrist and the root of the thumb. */
function palm(grip: Grip): Field {
  const wide = grip.closed ? 1 + (grip.closed - 1) * 0.72 : 1, slice = (y: number, w: number, front: number, back: number, n = 2.3) => ({ y, w, front, back, n });
  const flat = loft([
    // The top is a ball about the wrist joint, like the end of the arm, so no edge shows when the wrist bends.
    ...[0.0138, 0.0124, 0.0100, 0.0068, 0.0032].map((y) => { const r = Math.sqrt((WRIST - 0.0008) ** 2 - y * y); return slice(y, r, r, -r, 2); }), slice(-0.0020, WRIST - 0.0002, WRIST, -WRIST, 2),
    slice(-0.0070, 0.0138, 0.0158, -0.0156, 2.1), slice(-0.0180, 0.0130, 0.0190, -0.0190, 2.2), slice(-0.0300, 0.0122, 0.0228, -0.0224, 2.4),
    // Closed, the palm ends behind the knuckles: there finger lies against finger, and nothing but their line is seen.
    ...(grip.closed ? [slice(-0.0390, 0.0100, 0.0236, -0.0232, 2.5), slice(-0.0445, 0.0062, 0.0214, -0.0210, 2.4), slice(-0.0475, 0.0025, 0.0180, -0.0176, 2.3)]
      : [slice(-0.0410, 0.0104, 0.0244, -0.0240, 2.5), slice(-0.0480, 0.0082, 0.0238, -0.0234, 2.5), slice(-0.0535, 0.0044, 0.0202, -0.0198, 2.4)]),
  ]);
  const bent: Field = (x, y, z) => {
    const low = ease(y, -0.010, -0.040), across = z / (1 + (wide - 1) * low);
    // The knuckles lie on an arch, both along the hand and over its back.
    return flat(x + 0.0030 * low * Math.min(1.4, (across - 0.004) ** 2 / 0.020 ** 2), y < 0 ? y * (1 + (0.0462 / ARCH(across) - 1) * low) : y, across);
  };
  const [root, knuckle] = grip.thumb;
  return blend(0.012, bent,
    // Ball of the thumb, from the wrist to its knuckle, and the outer edge of the palm.
    stick(root, knuckle, 0.0108, (grip.thumbR ?? THUMB_R)[1]), egg([-0.0070, -0.0215, 0.0110 * wide], [0.0095, 0.0165, 0.0110]),
    egg([-0.0055, -0.0270, -0.0140 * wide], [0.0090, 0.0190, 0.0085]));
}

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
  const grip = SHAPES[shape], base = palm(grip), parting = grip.parting ?? [0.12, 0.55];
  const digits = [
    ...FINGERS.map((f, i) => digit(fingerPath(f, i, grip), [f.r[0] * 0.80, ...f.r], i < 3 ? parting : [parting[0] + 0.10, parting[1] + 0.10])),
    digit(grip.thumb, [0.0085, ...(grip.thumbR ?? THUMB_R).slice(1)], [0.28, 0.62], 0.03, 0),
  ];
  const body = solid(base, { min: [-0.045, -0.075, -0.045], max: [0.03, 0.022, 0.045], cell: 0.0018 });
  const whole = blend(0.020, base, ...digits.map((d) => d.field));
  softLight(body, whole, () => 1);
  // Fingers keep something of their own roundness, so each has a shaded lower side, as pencilled fingers do.
  for (const { geometry, share } of digits) softLight(geometry, whole, (i) => 1 - 0.5 * ease(share[i]!, 0.05, 0.6));
  lineScale(body, (at) => 1 + (FINGER_LINE - 1) * ease(Math.hypot(at.x, Math.min(0, at.y), at.z), 0.016, 0.031));
  for (const g of [body, ...digits.map((d) => d.geometry)]) g.scale(H, H, H);
  const marks: Mark[] = [
    ...(grip.dashes ?? []).map((i): Mark => ({ line: dash(digits[i]!, digits[i]!.joints[2]!, [1, 0, 0], [-0.62, 0.62]), on: i, width: 0.0024, taper: [0.40, 0.50] })),
    ...(grip.thumbDash ? [{ line: dash(digits[4]!, digits[4]!.joints[2]!, grip.thumbDash, [-0.55, 0.62]), on: 4, width: 0.0026, taper: [0.35, 0.50] } as Mark] : []),
    ...(grip.crease ? [{ line: crease(base), on: 'palm', width: 0.0036, taper: [0.15, 0.65] } as Mark] : []),
  ];
  const form = { palm: body, digits: digits.map((d) => d.geometry), marks };
  cache.set(shape, form);
  return form;
}

/** Lights the hand as one soft form, so that no crumbs of shadow collect between the fingers. `share`: how much of the light at a point follows that form; the rest follows the part itself. */
function softLight(geometry: THREE.BufferGeometry, form: Field, share: (vertex: number) => number): void {
  const at = geometry.getAttribute('position'), normal = geometry.getAttribute('normal'), n = new THREE.Vector3(), own = new THREE.Vector3(), e = 0.004;
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i), y = at.getY(i), z = at.getZ(i);
    n.set(form(x + e, y, z) - form(x - e, y, z), form(x, y + e, z) - form(x, y - e, z), form(x, y, z + e) - form(x, y, z - e)).normalize();
    // At the wrist it is lit like the arm it grows out of.
    own.fromBufferAttribute(normal, i).lerp(n, share(i) * ease(y, -0.004, -0.032)).normalize();
    normal.setXYZ(i, own.x, own.y, own.z);
  }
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
/** In the hand shaped `pen`: the spot on the pen between the fingertips, and the way its upper end points. */
export const PEN: { at: P3; up: P3 } = { at: [-0.0335, -0.0617, 0.0249], up: [0.849, 0.493, 0.188] };
