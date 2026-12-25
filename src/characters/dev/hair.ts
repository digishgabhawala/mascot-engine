import * as THREE from 'three';
import { surface, type Surface } from '../../engine/kit.ts';
import { inkLine } from '../../shapes/index.ts';
import { ease, gridMesh, onSection, perVertex, sections, strip, through, type OnForm, type P3 } from './form.ts';
import { H, JOINT, PALETTE, fromFront, seat } from './size.ts';

/**
 * Dev's hair: a cap with a drawn hairline, and a dozen large locks on top that make the outline.
 * Everything starts at the parting above his left eye. Most of it sweeps up and over to his right
 * and ends in flicks; a smaller bunch falls to his left and back.
 *
 * A lock is a flat brush stroke that always shows its broad side to the viewer, like the strokes of
 * a drawing. Each is given twice: as drawn from the front and as drawn from the side. In between,
 * its points glide from one place to the other. What differs between the two is mostly depth, which
 * neither drawing shows, so a turning head looks as if its hair simply turned with it.
 *
 * Thin strands part from the locks near their ends, and small tufts grow out of the cap at the back
 * and on his right. They give the outline its many fine points, from every side.
 *
 * Heights of locks and hairline are as seen in a standard picture, so they can be compared with a
 * drawing; `fromFront` turns them into heights in space.
 */
const CAP = sections([
  { y: 0.7395, w: 0.034, front: 0.02, back: -0.036, n: 2.2 },
  { y: 0.7655, w: 0.050, front: 0.03, back: -0.0385, n: 2.2 },
  { y: 0.7935, w: 0.0665, front: 0.05, back: -0.048, n: 2.2 },
  // The sideburns lie flat on the cheeks, so they do not hide the ears from the front.
  { y: 0.8189, w: 0.0702, front: 0.078, back: -0.058, n: 2.4 },
  { y: 0.8340, w: 0.0750, front: 0.085, back: -0.066, n: 2.4 },
  { y: 0.8480, w: 0.0865, front: 0.092, back: -0.0715, n: 2.35 },
  { y: 0.8713, w: 0.0915, front: 0.0995, back: -0.080, n: 2.35 },
  { y: 0.9003, w: 0.0895, front: 0.1005, back: -0.081, n: 2.3 },
  { y: 0.9243, w: 0.0835, front: 0.0990, back: -0.077, n: 2.3 },
  { y: 0.9420, w: 0.0735, front: 0.0940, back: -0.067, n: 2.2 },
  { y: 0.9550, w: 0.0570, front: 0.0780, back: -0.052, n: 2.1 },
  { y: 0.9635, w: 0.0390, front: 0.0560, back: -0.034, n: 2 },
  { y: 0.9690, w: 0.0200, front: 0.0350, back: -0.012, n: 2 },
  { y: 0.9715, w: 0.0005, front: 0.0165, back: 0.0155, n: 2 },
]);
const TOP = 0.9715;

/** Lower edge of the hair: degrees round the head (0 = front, + = his left), height as seen. */
const EDGE: readonly (readonly [number, number])[] = [
  [-180, 0.7410], [-172, 0.7530], [-164, 0.7500], [-152, 0.7740], [-138, 0.7820], [-122, 0.7980], [-108, 0.8300], [-99, 0.8420],
  [-92, 0.8390], [-86, 0.8210], [-82, 0.8220], [-77, 0.8460], [-72, 0.8650], [-65, 0.8780], [-57, 0.8840], [-49, 0.8870], [-36, 0.8890], [-24, 0.8930], [-13, 0.9040],
  [-6, 0.9080], [1, 0.9080], [8, 0.9160], [18, 0.9185], [28, 0.9190], [36, 0.9170], [43, 0.9120], [50, 0.9030], [57, 0.8930], [65, 0.8810], [72, 0.8660],
  [77, 0.8460], [82, 0.8220], [86, 0.8210], [92, 0.8390], [99, 0.8420], [108, 0.8300], [122, 0.7980], [136, 0.7820], [148, 0.7760], [160, 0.7520], [168, 0.7560], [180, 0.7410],
];
const edgeAt = (degrees: number): number => {
  const d = ((degrees + 540) % 360) - 180;
  let i = 0;
  while (i < EDGE.length - 2 && d > EDGE[i + 1]![0]) i++;
  const [a, ya] = EDGE[i]!, [b, yb] = EDGE[i + 1]!;
  return fromFront(ya + ((yb - ya) * (d - a)) / (b - a), 0.01 + 0.088 * Math.cos((d * Math.PI) / 180));
};

/** Points of a lock as drawn: across the picture, height, and depth, which that picture does not show. */
interface Lock {
  /** [x, height as seen, z] */
  front: readonly P3[];
  /** [z, height as seen, x], from his left. */
  side: readonly P3[];
  /** From his right, where it differs: the sweep then lies back over the head, and the bunch on his left makes the flicks in front. */
  right?: readonly P3[];
  /** Lies on the skin and goes round with it; the others stand off from the head. */
  lies?: boolean;
  /** Widest part, from the front and from the side. */
  width: readonly [number, number];
  /** Where it begins to narrow, 0 to 1, and its width at the root as a share of the widest. */
  narrow?: number;
  root?: number;
  /** Order of the strokes: how far this one is held towards the viewer. */
  over: number;
  /** The edge that is in shadow and carries the pen line, and how much of the width is shaded at most. */
  under: -1 | 1;
  shaded?: number;
  /** Pen line along that edge: from, to, width. */
  rim?: readonly [number, number, number];
  /** Light streaks: across (-1 to 1, 1 = the shaded edge), from, to, width. */
  streaks?: readonly (readonly [number, number, number, number])[];
  /** Thin strands that part from it: where they leave it (0 to 1), across there, how far off its end is (+ = the shaded side), how much further than the lock it reaches (share of the lock), width. */
  strands?: readonly (readonly [number, number, number, number, number])[];
}

const LOCKS: readonly Lock[] = [
  // Swept to his right and forward: long strokes that start at the crown and lie along the head. Each
  // lies over the one below it, like roof tiles, so its lower edge shows. Only their ends leave the head.
  { // the low edge over the forehead
    front: [[0.030, 0.926, 0.085], [0.006, 0.928, 0.098], [-0.020, 0.919, 0.100], [-0.045, 0.906, 0.096], [-0.066, 0.898, 0.086], [-0.085, 0.8935, 0.075]],
    side: [[0.020, 0.938, 0.045], [0.050, 0.940, 0.025], [0.075, 0.932, 0.010], [0.093, 0.918, 0.000], [0.103, 0.904, -0.008], [0.107, 0.892, -0.014]],
    right: [[0.090, 0.926, 0.030], [0.100, 0.928, 0.000], [0.094, 0.920, -0.030], [0.080, 0.908, -0.055], [0.064, 0.897, -0.070], [0.050, 0.884, -0.080]],
    lies: true, width: [0.036, 0.034], over: 0.004, under: -1, shaded: 0.55,
    strands: [[0.20, 0.3, 0.026, -0.42, 0.017], [0.45, 0.4, 0.022, -0.18, 0.016]],
  },
  { // drops past his right temple
    front: [[0.034, 0.928, 0.085], [0.010, 0.941, 0.100], [-0.020, 0.938, 0.104], [-0.050, 0.927, 0.100], [-0.080, 0.914, 0.090], [-0.099, 0.902, 0.085], [-0.1105, 0.886, 0.082]],
    side: [[0.000, 0.944, 0.050], [0.034, 0.955, 0.035], [0.068, 0.952, 0.018], [0.097, 0.941, 0.004], [0.117, 0.926, -0.006], [0.127, 0.909, -0.014], [0.128, 0.890, -0.018]],
    right: [[0.085, 0.932, 0.030], [0.092, 0.944, 0.000], [0.078, 0.942, -0.035], [0.055, 0.930, -0.060], [0.035, 0.915, -0.078], [0.022, 0.902, -0.086], [0.012, 0.885, -0.090]],
    width: [0.042, 0.038], over: 0.012, under: -1, shaded: 0.42, rim: [0.30, 0.94, 0.0042], streaks: [[-0.10, 0.22, 0.66, 0.0034], [-0.50, 0.40, 0.78, 0.0024], [0.12, 0.40, 0.74, 0.0020]],
    strands: [[0.42, 0.55, 0.016, -0.12, 0.018]],
  },
  { // the big one
    front: [[0.036, 0.934, 0.080], [0.018, 0.956, 0.095], [-0.014, 0.9625, 0.100], [-0.048, 0.954, 0.098], [-0.080, 0.942, 0.090], [-0.101, 0.941, 0.085], [-0.1155, 0.9520, 0.082]],
    side: [[-0.022, 0.950, 0.050], [0.014, 0.966, 0.038], [0.050, 0.967, 0.024], [0.084, 0.956, 0.010], [0.111, 0.944, 0.000], [0.131, 0.944, -0.010], [0.1445, 0.9560, -0.018]],
    right: [[0.072, 0.945, 0.030], [0.070, 0.962, 0.000], [0.050, 0.966, -0.035], [0.022, 0.958, -0.065], [-0.005, 0.946, -0.082], [-0.028, 0.941, -0.090], [-0.045, 0.946, -0.094]],
    width: [0.046, 0.044], over: 0.020, under: -1, shaded: 0.32, rim: [0.22, 0.95, 0.0046], streaks: [[0.16, 0.14, 0.64, 0.0042], [-0.18, 0.28, 0.80, 0.0034], [-0.52, 0.22, 0.60, 0.0024], [-0.02, 0.50, 0.88, 0.0020]],
    strands: [[0.45, 0.6, 0.014, -0.08, 0.018], [0.50, -0.5, -0.012, -0.14, 0.016]],
  },
  { // the one behind it, along the top of the head
    front: [[0.038, 0.938, 0.082], [0.027, 0.968, 0.096], [-0.002, 0.9815, 0.100], [-0.034, 0.9775, 0.098], [-0.062, 0.9650, 0.092], [-0.0795, 0.9640, 0.087], [-0.0915, 0.9730, 0.083]],
    side: [[-0.034, 0.954, 0.050], [-0.004, 0.978, 0.036], [0.030, 0.984, 0.024], [0.062, 0.976, 0.012], [0.086, 0.965, 0.002], [0.103, 0.965, -0.006], [0.1155, 0.9760, -0.014]],
    right: [[0.055, 0.955, 0.030], [0.045, 0.975, 0.005], [0.020, 0.982, -0.020], [-0.012, 0.976, -0.045], [-0.040, 0.965, -0.060], [-0.056, 0.963, -0.070], [-0.069, 0.970, -0.075]],
    width: [0.042, 0.042], over: 0.026, under: -1, shaded: 0.26, rim: [0.18, 0.94, 0.0044], streaks: [[0.18, 0.16, 0.70, 0.0040], [-0.16, 0.24, 0.80, 0.0030], [-0.46, 0.30, 0.66, 0.0022]],
    strands: [[0.45, 0.6, 0.013, -0.06, 0.017], [0.42, -0.5, -0.014, -0.16, 0.016]],
  },
  { // rounds off the top; its end lies down on the lock in front of it
    front: [[0.042, 0.938, 0.080], [0.036, 0.966, 0.090], [0.018, 0.9860, 0.092], [-0.008, 0.9905, 0.090], [-0.034, 0.9855, 0.086], [-0.0580, 0.9755, 0.078]],
    side: [[-0.040, 0.950, 0.050], [-0.026, 0.976, 0.034], [0.000, 0.9900, 0.020], [0.030, 0.9930, 0.008], [0.058, 0.9870, 0.000], [0.0840, 0.9760, -0.006]],
    right: [[0.020, 0.950, 0.030], [0.012, 0.968, 0.020], [-0.006, 0.981, 0.005], [-0.028, 0.983, -0.010], [-0.046, 0.979, -0.020], [-0.063, 0.984, -0.028]],
    width: [0.036, 0.040], over: 0.022, under: -1, shaded: 0.22, streaks: [[0.10, 0.25, 0.78, 0.0036], [-0.30, 0.30, 0.70, 0.0024]],
    strands: [[0.35, -0.4, -0.022, -0.20, 0.016]],
  },
  { // cowlick
    front: [[0.040, 0.930, 0.082], [0.0485, 0.952, 0.086], [0.0515, 0.973, 0.078], [0.0445, 0.990, 0.064], [0.0300, 1.0030, 0.046]],
    side: [[-0.046, 0.940, 0.050], [-0.047, 0.960, 0.038], [-0.044, 0.978, 0.024], [-0.036, 0.993, 0.012], [-0.0235, 1.0040, 0.002]],
    right: [[0.026, 0.945, 0.030], [0.030, 0.966, 0.020], [0.037, 0.983, 0.008], [0.049, 0.996, 0.000], [0.066, 1.004, -0.006]],
    width: [0.036, 0.028], narrow: 0.30, over: 0.040, under: -1, shaded: 0.26, rim: [0.10, 0.80, 0.0042], streaks: [[0.12, 0.16, 0.70, 0.0036], [-0.30, 0.28, 0.66, 0.0022]],
    strands: [[0.30, -0.5, -0.019, -0.12, 0.018], [0.22, -0.6, -0.030, -0.40, 0.017]],
  },
  // His left.
  { // down past the temple
    front: [[0.048, 0.924, 0.078], [0.064, 0.915, 0.076], [0.074, 0.897, 0.068], [0.0795, 0.876, 0.058], [0.0825, 0.856, 0.048]],
    side: [[0.050, 0.936, 0.070], [0.056, 0.922, 0.078], [0.056, 0.907, 0.082], [0.052, 0.892, 0.084], [0.044, 0.877, 0.085]],
    width: [0.032, 0.036], over: 0.006, under: 1, shaded: 0.40, rim: [0.10, 0.90, 0.0040], streaks: [[-0.10, 0.25, 0.72, 0.0036]],
  },
  { // the lower flick at the back
    front: [[0.044, 0.926, 0.070], [0.066, 0.931, 0.056], [0.085, 0.920, 0.034], [0.099, 0.902, 0.010], [0.1125, 0.880, -0.010]],
    side: [[-0.030, 0.925, 0.070], [-0.052, 0.928, 0.066], [-0.071, 0.920, 0.058], [-0.085, 0.904, 0.050], [-0.0950, 0.881, 0.040]],
    right: [[0.070, 0.935, 0.040], [0.100, 0.942, 0.030], [0.118, 0.930, 0.015], [0.128, 0.912, 0.005], [0.129, 0.893, 0.000]],
    width: [0.044, 0.042], over: 0.018, under: 1, shaded: 0.36, rim: [0.08, 0.90, 0.0046], streaks: [[-0.10, 0.22, 0.74, 0.0044]],
    strands: [[0.40, -0.5, -0.014, -0.10, 0.017], [0.45, 0.5, 0.014, -0.14, 0.016]],
  },
  { // the upper flick at the back
    front: [[0.044, 0.930, 0.066], [0.061, 0.9455, 0.056], [0.079, 0.9485, 0.034], [0.094, 0.942, 0.010], [0.1080, 0.9290, -0.012]],
    side: [[-0.028, 0.936, 0.060], [-0.046, 0.947, 0.056], [-0.064, 0.950, 0.048], [-0.081, 0.943, 0.040], [-0.0965, 0.9305, 0.030]],
    right: [[0.042, 0.944, 0.040], [0.066, 0.965, 0.030], [0.094, 0.970, 0.010], [0.117, 0.961, 0.000], [0.1330, 0.944, -0.010]],
    width: [0.036, 0.034], over: 0.034, under: 1, shaded: 0.32, rim: [0.08, 0.88, 0.0046], streaks: [[-0.05, 0.24, 0.74, 0.0042]],
    strands: [[0.35, -0.5, -0.018, -0.10, 0.017], [0.45, 0.5, 0.013, -0.08, 0.015]],
  },
  { // his right temple, seen only from that side
    front: [[-0.044, 0.924, 0.040], [-0.054, 0.915, 0.042], [-0.060, 0.900, 0.040], [-0.064, 0.888, 0.034], [-0.066, 0.876, 0.028]],
    side: [[0.050, 0.936, -0.070], [0.056, 0.922, -0.078], [0.056, 0.907, -0.082], [0.052, 0.892, -0.084], [0.044, 0.877, -0.085]],
    lies: true, width: [0.026, 0.036], over: 0.002, under: 1, shaded: 0.40,
  },
  { // the same two flicks on his right, hidden from the front by the sweep
    front: [[-0.024, 0.905, 0.005], [-0.040, 0.903, -0.020], [-0.052, 0.893, -0.040], [-0.060, 0.878, -0.054], [-0.064, 0.860, -0.064]],
    side: [[-0.030, 0.925, -0.070], [-0.052, 0.928, -0.066], [-0.071, 0.920, -0.058], [-0.085, 0.904, -0.050], [-0.0950, 0.881, -0.040]],
    width: [0.040, 0.042], over: 0.010, under: -1, shaded: 0.36, rim: [0.08, 0.90, 0.0046], streaks: [[-0.10, 0.22, 0.74, 0.0044]],
  },
  {
    front: [[-0.022, 0.915, 0.005], [-0.036, 0.918, -0.018], [-0.048, 0.914, -0.038], [-0.057, 0.904, -0.052], [-0.063, 0.890, -0.062]],
    side: [[-0.028, 0.936, -0.060], [-0.046, 0.947, -0.056], [-0.064, 0.950, -0.048], [-0.081, 0.943, -0.040], [-0.0965, 0.9305, -0.030]],
    width: [0.034, 0.034], over: 0.016, under: -1, shaded: 0.32, rim: [0.08, 0.88, 0.0046], streaks: [[-0.05, 0.24, 0.74, 0.0042]],
  },
  { // one pointed lock on the forehead
    front: [[0.030, 0.938, 0.088], [0.010, 0.928, 0.098], [-0.004, 0.906, 0.102], [-0.0135, 0.878, 0.102]],
    side: [[0.074, 0.934, 0.020], [0.086, 0.926, 0.010], [0.093, 0.908, 0.004], [0.096, 0.884, 0.000]],
    lies: true, width: [0.030, 0.026], narrow: 0.30, over: 0.010, under: -1, shaded: 0.42,
  },
];

const MIDDLE = new THREE.Vector3(0, 0.885, 0.01);
/** Points along a lock and round its section. */
const STEPS = 36, ROUND = 10;

export interface Hair {
  root: THREE.Group;
  /** Lays the locks as they look from this angle, in degrees round the head and above it. */
  look(yaw: number, pitch: number): void;
}

export function buildHair(): Hair {
  const root = new THREE.Group();
  const tones = { color: PALETTE.hair, shade: PALETTE.hairShade, light: PALETTE.hairLight, lightWidth: 0.010, region: 'hair', edge: 0.0115, fold: 'none', shadowAt: -0.99, inside: 0.4, drops: 0.017 } as const;
  const plain = surface(tones);
  const light = surface({ color: PALETTE.hairLight, region: 'hair', edge: 'none', fold: 'none', shadowAt: -1, receives: false, layer: 2 });

  // Cap. Rows: up the inside, round the rim, then up the outside to the crown.
  const turns: number[] = [];
  for (let d = -180; d < 180; d += 1.5) turns.push(d);
  const outer = 30, rise = (i: number) => Math.sin((i / outer) * Math.PI / 2) ** 0.9;
  const cap = gridMesh(outer + 6, turns.length, (i, j) => {
    const d = turns[j]!, edge = edgeAt(d);
    if (i >= 5) return onSection(CAP, edge + (TOP - edge) * rise(i - 5), d);
    const y = [edge + 0.06, edge + 0.03, edge + 0.004, edge + 0.0005, edge - 0.0006][i]!, k = [0.012, 0.011, 0.010, 0.006, 0.0025][i]!;
    const p = onSection(CAP, Math.max(edge, Math.min(TOP - 0.02, y)), d), to = new THREE.Vector3(0, 0, 0.01).sub(p).setY(0).normalize();
    return p.addScaledVector(to, k).setY(y);
  }, { loop: true });
  const pole = cap.getAttribute('normal'); // all of the top row is one point
  const point = cap.getAttribute('position'), last = pole.count - turns.length;
  for (let i = last; i < pole.count; i++) { pole.setXYZ(i, 0, 1, 0); point.setXYZ(i, 0, point.getY(last), 0.016); }
  // The lower part at the back and round the ears is in shadow, with a zigzag edge.
  const position = cap.getAttribute('position');
  perVertex(cap, 'shadowMask', (i) => {
    const d = Math.abs((Math.atan2(position.getX(i), position.getZ(i) - 0.01) * 180) / Math.PI);
    return 0.5 + (shadeEdge(d, position.getY(i)) - position.getY(i)) * 30;
  });
  root.add(new THREE.Mesh(seat(cap, JOINT.head), plain));
  for (const [from, to, high, low, w] of CAP_STREAKS) {
    const s = strip((k, side) => {
      const half = (w / 2) * Math.sin(Math.PI * k) ** 0.75, d = from + (to - from) * k, y = high + (low - high) * k;
      const at = onSection(CAP, y, d + (side * half * 57.3) / 0.085);
      return { at, normal: at.clone().sub(MIDDLE).normalize() };
    });
    root.add(new THREE.Mesh(seat(s, JOINT.head), light));
  }

  const strokes = LOCKS.map((lock) => new Stroke(lock, plain, light));
  const tufts = new Tufts(plain, light);
  root.add(...strokes.map((s) => s.root), tufts.root);
  let seen = '';
  const look = (yaw: number, pitch: number): void => {
    // Small nods change nothing; seen from well above, the strokes lie down on the crown.
    const above = pitch > 20 ? Math.min(60, pitch) - 8.5 : 11.5, key = `${yaw} ${above}`;
    if (key === seen) return;
    seen = key;
    const turn = (yaw * Math.PI) / 180, up = (above * Math.PI) / 180;
    strokes.forEach((s) => s.look(turn, up));
    tufts.look(new THREE.Vector3(Math.sin(turn) * Math.cos(up), Math.sin(up), Math.cos(turn) * Math.cos(up)));
  };
  look(0, 0);
  return { root, look };
}

/** Height where the base brown turns to shadow brown, by degrees away from the front: uneven points leaning back, as if locks ended there. */
const SHADE_LINE = through([
  [0, 0.86], [50, 0.862], [62, 0.884], [72, 0.900], [80, 0.877], [90, 0.905], [103, 0.880], [112, 0.908], [128, 0.872], [137, 0.900], [152, 0.866], [160, 0.892], [180, 0.868],
]);
const shadeEdge = (degrees: number, y: number) => SHADE_LINE(degrees + (y - 0.885) * 420);

/** From and to (degrees round the head), height at both ends, width. */
const CAP_STREAKS: readonly (readonly [number, number, number, number, number])[] = [
  [172, 176, 0.955, 0.900, 0.0036], [150, 160, 0.958, 0.905, 0.0036], [-168, -170, 0.950, 0.890, 0.0036], [-150, -158, 0.955, 0.895, 0.0036], [-128, -140, 0.950, 0.900, 0.0034],
  [128, 140, 0.950, 0.895, 0.0036], [108, 120, 0.945, 0.885, 0.0036],
];

/** How a brush stroke is drawn along its curve. */
type Paint = Pick<Lock, 'narrow' | 'root' | 'under' | 'shaded' | 'rim' | 'streaks'> & { widest: number };

/** One brush stroke that shows its broad side to the viewer. Its points are worked out afresh for every angle; which point is joined to which never changes. */
class Brush {
  readonly root = new THREE.Group();
  private readonly shape = new THREE.BufferGeometry();
  private readonly host: Surface;
  private readonly light: Surface;
  private readonly steps: number;

  constructor(host: Surface, light: Surface, steps: number) {
    this.host = host;
    this.light = light;
    this.steps = steps;
    const index: number[] = [];
    for (let i = 0; i < steps; i++) for (let j = 0; j < ROUND; j++) {
      const a = i * ROUND + j, b = i * ROUND + ((j + 1) % ROUND), c = a + ROUND, d = b + ROUND;
      index.push(a, c, b, b, c, d);
    }
    for (let j = 1; j < ROUND - 1; j++) index.push(0, j, j + 1); // closes the root
    this.shape.setIndex(index);
    for (const [name, size] of [['position', 3], ['normal', 3], ['lineScale', 1], ['shadowMask', 1]] as const) {
      this.shape.setAttribute(name, new THREE.Float32BufferAttribute(new Float32Array((steps + 1) * ROUND * size), size));
    }
    const mesh = new THREE.Mesh(this.shape, host);
    mesh.frustumCulled = false;
    this.root.add(mesh);
  }

  /** `flat`: 0 to 1, how far its lines have faded. `far`: 0 to 1, how much its other edge needs a line too. */
  draw(points: readonly THREE.Vector3[], { widest, narrow = 0.45, root: atRoot = 0.55, under, shaded = 0.35, rim, streaks = [] }: Paint, viewer: THREE.Vector3, flat = 0, far = 0) {
    const { shape, steps } = this;
    const curve = new THREE.CatmullRomCurve3([...points], false, 'centripetal');
    curve.arcLengthDivisions = 120;
    const length = curve.getLength();
    const wide = (t: number): number => {
      const swell = atRoot + (1 - atRoot) * Math.sin(Math.min(1, t / Math.max(0.2, narrow)) * Math.PI / 2);
      const run = Math.max(0, (t - narrow) / (1 - narrow));
      return widest * swell * Math.max(0.004, 1 - run ** 1.3);
    };
    const frame = (t: number) => {
      const at = curve.getPointAt(t), along = curve.getTangentAt(t);
      // Faces the viewer, with a little of its true lie so that a lock pointing at him does not twist.
      const up = at.clone().sub(MIDDLE).normalize().multiplyScalar(0.25).add(viewer);
      up.addScaledVector(along, -up.dot(along)).normalize();
      return { at, along, up, side: along.clone().cross(up) };
    };
    const put = ({ at, up, side: s }: ReturnType<typeof frame>, w: number, v: number, dome: number): OnForm => ({
      at: at.clone().addScaledVector(s, (v * w) / 2).addScaledVector(up, dome * w * 0.07),
      normal: up.clone().addScaledVector(s, v * 0.3).normalize(),
    });
    const metres = ({ at, normal }: OnForm): OnForm => ({ at: at.sub(new THREE.Vector3(...JOINT.head)).multiplyScalar(H), normal });

    const position = shape.getAttribute('position'), normal = shape.getAttribute('normal'), scale = shape.getAttribute('lineScale'), shadow = shape.getAttribute('shadowMask');
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, f = frame(t), w = wide(t), band = 2 * shaded * Math.sin(Math.PI * Math.min(1, 0.05 + t * 0.97)) ** 0.8;
      for (let j = 0; j < ROUND; j++) {
        const a = (j / ROUND) * Math.PI * 2, v = Math.cos(a), n = i * ROUND + j;
        const { at, normal: out } = metres(put(f, w, v, Math.sin(a)));
        position.setXYZ(n, at.x, at.y, at.z);
        normal.setXYZ(n, Math.sin(a) < -0.01 ? -out.x : out.x, Math.sin(a) < -0.01 ? -out.y : out.y, Math.sin(a) < -0.01 ? -out.z : out.z);
        scale.setX(n, Math.min(1, ((1 - t) * length) / 0.034)); // the outline runs out to a point
        shadow.setX(n, 0.5 + (v * under - (1 - band)) * 3);
      }
    }
    for (const a of [position, normal, scale, shadow]) a.needsUpdate = true;
    shape.computeBoundingSphere();
    shape.computeBoundingBox();

    for (const old of this.root.children.slice(1)) { (old as THREE.Mesh).geometry.dispose(); old.removeFromParent(); }
    const on = (t: number, v: number) => put(frame(t), wide(t), v, Math.sqrt(Math.max(0, 1 - v * v)));
    for (const [v, from, to, w] of streaks) {
      this.root.add(new THREE.Mesh(strip((s, edge) => {
        const t = from + (to - from) * s, half = (w / 2) * (1 - flat) * Math.sin(Math.PI * s) ** 0.75;
        return metres(on(t, v * under + (edge * half * 2) / Math.max(0.004, wide(t))));
      }, 20), this.light));
    }
    if (rim) {
      const [from, to, w] = rim;
      const pen = (a: number, b: number, v: number, thick: number, taper: readonly [number, number]) =>
        this.root.add(inkLine(Array.from({ length: 29 }, (_, i) => metres(on(a + ((b - a) * i) / 28, v))), { host: this.host, width: thick * H * (1 - flat), taper, layer: 16 }));
      pen(from, to, 0.93 * under, w, [0.25, 0.45]);
      if (far > 0) pen(0.55, 0.985, -0.93 * under, w * 0.8 * far, [0.5, 0.5]); // sets the tip off where it lies over other hair
    }
    return { frame, wide, length };
  }
}

/** One lock with the strands that part from it. */
class Stroke {
  readonly root = new THREE.Group();
  private readonly lock: Lock;
  private readonly body: Brush;
  private readonly strands: readonly Brush[];

  constructor(lock: Lock, host: Surface, light: Surface) {
    this.lock = lock;
    this.body = new Brush(host, light, STEPS);
    this.strands = (lock.strands ?? []).map(() => new Brush(host, light, 20));
    this.root.add(this.body.root, ...this.strands.map((s) => s.root));
  }

  look(turn: number, above: number): void {
    const { front, side, width, over, under, strands = [], right = side, lies } = this.lock;
    const sin = Math.sin(turn), cos = Math.cos(turn);
    const k = sin ** 2, other = sin < 0 ? right : side;
    // Between the side and the back the sweep turns end-on; there it lies down behind the crown.
    const behind = Math.max(0, -cos), flat = Math.sin(Math.PI * behind) ** 2, low = 0.05 * flat;
    const viewer = new THREE.Vector3(sin * Math.cos(above), Math.sin(above), cos * Math.cos(above));
    const points = front.map(([x0, seen0, z0], i) => {
      const [z1, seen1, x1] = other[i]!;
      let x = x0 + (x1 - x0) * k, z = z0 + (z1 - z0) * k;
      // On the way to his right the two bunches pass each other; straight from place to place they would
      // cut through the head and fold up. There each point moves across the picture instead.
      if (sin < 0 && cos > 0 && !lies) {
        const across = x0 + (z1 - x0) * k, deep = z0 + (-x1 - z0) * k;
        x = across * cos + deep * sin;
        z = -across * sin + deep * cos;
      }
      const near = x * sin + z * cos;
      return new THREE.Vector3(x, fromFront(seen0 + (seen1 - seen0) * k - low, near), z).addScaledVector(viewer, over * (1 - flat));
    });
    // On their way from the back to the front, the flicks on his left are seen end-on; their inner lines would only be scribble.
    const quiet = Math.max(flat, right !== side && under === 1 && cos < 0 ? ease(-sin, 0.30, 0.55) * (1 - ease(-sin, 0.88, 0.97)) : 0);
    const { frame, wide, length } = this.body.draw(points, { ...this.lock, widest: width[0] + (width[1] - width[0]) * k }, viewer, quiet, ease(-sin, 0.1, 0.5));
    strands.forEach(([from, across, off, beyond, w], n) => {
      const path = Array.from({ length: 7 }, (_, i) => {
        const s = i / 6, t = from + (1 + beyond - from) * s, { at, along, side: out, up } = frame(Math.min(1, t));
        const v = across * (wide(Math.min(1, t)) / 2) * (1 - s ** 2) + off * s ** 2.2;
        return at.addScaledVector(along, Math.max(0, t - 1) * length).addScaledVector(out, v * under).addScaledVector(up, 0.003 * (1 - flat));
      });
      this.strands[n]!.draw(path, { widest: w * (1 - flat), narrow: 0.35, root: 0.3, under, shaded: 0.3, rim: [0.12, 0.92, 0.0034] }, viewer, quiet);
    });
  }
}

/**
 * A small tuft: a short pointed strand that grows out of the cap at one place and stands off from it
 * at its end. Unlike a lock it keeps its place on the head from all sides, so every outline gets its points.
 * Degrees round the head and height where it starts, the same where it ends, how far its end stands off, width.
 */
type Tuft = readonly [number, number, number, number, number, number];
const TUFTS: readonly Tuft[] = [
  // His right side and the back of it: combed back and down.
  [-62, 0.945, -92, 0.915, 0.016, 0.024], [-84, 0.952, -118, 0.930, 0.020, 0.026], [-98, 0.925, -126, 0.893, 0.017, 0.026], [-118, 0.905, -142, 0.868, 0.015, 0.024], [-128, 0.945, -158, 0.915, 0.018, 0.026],
  // The back.
  [-160, 0.915, -176, 0.872, 0.014, 0.024], [172, 0.940, 184, 0.900, 0.014, 0.024], [150, 0.910, 164, 0.866, 0.014, 0.024],
  // The crown.
  [-120, 0.968, -140, 0.956, 0.022, 0.022], [170, 0.968, 178, 0.952, 0.024, 0.022],
];

class Tufts {
  readonly root = new THREE.Group();
  private readonly brushes: readonly Brush[];
  private readonly paths: readonly (readonly THREE.Vector3[])[];

  constructor(host: Surface, light: Surface) {
    this.brushes = TUFTS.map(() => new Brush(host, light, 18));
    this.paths = TUFTS.map(([d0, y0, d1, y1, off]) => Array.from({ length: 6 }, (_, i) => {
      const s = i / 5, at = onSection(CAP, y0 + (y1 - y0) * s, d0 + (d1 - d0) * s);
      return at.addScaledVector(at.clone().sub(MIDDLE).normalize(), -0.003 + (off + 0.003) * s ** 1.7);
    }));
    this.root.add(...this.brushes.map((b) => b.root));
  }

  look(viewer: THREE.Vector3): void {
    this.brushes.forEach((b, i) => {
      const path = this.paths[i]!, out = path[3]!.clone().sub(MIDDLE).normalize();
      // The lower edge is the shaded one, seen from outside; it stays the same edge from everywhere.
      const under = path[5]!.clone().sub(path[0]!).cross(out).y > 0 ? -1 : 1;
      // Straight ahead of the viewer it is only a fine line; at the outline it is a point of its own.
      const facing = Math.max(0, out.dot(viewer));
      b.draw(path, { widest: TUFTS[i]![5], narrow: 0.32, root: 0.7, under, shaded: 0.34 * (1 - 0.5 * facing), rim: [0.10, 0.94, 0.0038 * (1 - 0.6 * facing)] }, viewer);
    });
  }
}
