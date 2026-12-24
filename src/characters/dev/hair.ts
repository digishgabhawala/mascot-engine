import * as THREE from 'three';
import { surface, type Surface } from '../../engine/kit.ts';
import { inkLine } from '../../shapes/index.ts';
import { gridMesh, onSection, perVertex, ribbon, sections, strip, through, type OnForm, type P3 } from './form.ts';
import { H, JOINT, PALETTE, fromFront, seat } from './size.ts';

/**
 * Dev's hair: a cap with a drawn hairline, and separate locks on top that make the outline.
 * Everything starts at the parting above his left eye. Most of it sweeps up and over to his right
 * and ends in flicks; a smaller bunch falls to his left and back.
 *
 * Heights of locks and hairline are as seen in the standard front picture, so they can be compared
 * with a drawing; `fromFront` turns them into heights in space.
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
  { y: 0.9454, w: 0.0745, front: 0.0965, back: -0.068, n: 2.2 },
  { y: 0.9610, w: 0.0570, front: 0.0870, back: -0.053, n: 2.1 },
  { y: 0.9705, w: 0.0390, front: 0.0700, back: -0.034, n: 2 },
  { y: 0.9765, w: 0.0200, front: 0.0450, back: -0.012, n: 2 },
  { y: 0.9790, w: 0.0005, front: 0.0185, back: 0.0175, n: 2 },
]);
const TOP = 0.9790;

/** Lower edge of the hair: degrees round the head (0 = front, + = his left), height as seen. */
const EDGE: readonly (readonly [number, number])[] = [
  [-180, 0.7410], [-172, 0.7530], [-164, 0.7500], [-152, 0.7740], [-138, 0.7820], [-122, 0.7980], [-108, 0.8380], [-96, 0.8560],
  [-89, 0.8440], [-83, 0.8190], [-78, 0.8230], [-72, 0.8500], [-62, 0.8530], [-55, 0.8580], [-49, 0.8790], [-36, 0.8860], [-24, 0.8920], [-13, 0.9040],
  [-6, 0.9080], [1, 0.9080], [8, 0.9160], [18, 0.9185], [28, 0.9190], [36, 0.9140], [42, 0.8990], [48, 0.8720], [54, 0.8560], [64, 0.8550], [72, 0.8480],
  [78, 0.8230], [83, 0.8190], [89, 0.8440], [96, 0.8560], [108, 0.8380], [122, 0.7980], [136, 0.7820], [148, 0.7760], [160, 0.7520], [168, 0.7560], [180, 0.7410],
];
const edgeAt = (degrees: number): number => {
  const d = ((degrees + 540) % 360) - 180;
  let i = 0;
  while (i < EDGE.length - 2 && d > EDGE[i + 1]![0]) i++;
  const [a, ya] = EDGE[i]!, [b, yb] = EDGE[i + 1]!;
  return fromFront(ya + ((yb - ya) * (d - a)) / (b - a), 0.01 + 0.088 * Math.cos((d * Math.PI) / 180));
};

interface Lock {
  /** Points as [x, height as seen from the front, z]. */
  path: readonly P3[];
  /** Width of the broad side at its widest, and thickness as a share of it. */
  width: number;
  thick?: number;
  /** Direction the broad side faces; default: away from the middle of the head. */
  face?: P3;
  /** Which edge is in shadow and carries the pen line (-1 or 1 across the lock), and how much is shaded. */
  under?: -1 | 1;
  shaded?: number;
  /** Where the lock begins to narrow, 0 to 1. */
  narrow?: number;
  /** Width at the root as a share of the widest. */
  root?: number;
  /** Light streaks: [across -1..1, from, to, width]. */
  streaks?: readonly (readonly [number, number, number, number])[];
  /** Pen lines along the edges: from, to, width, and the edge (default: the lower one). */
  rims?: readonly (readonly [number, number, number, (-1 | 1)?])[];
  /** Only there for the outline from the side: no lines or tones of its own, and tucked away in front and back views. */
  twin?: boolean;
  /** Lies flatter when the head is turned, where its bow would be seen end-on as a round bump. */
  settles?: number;
  /** Drops a shadow on the forehead. */
  casts?: boolean;
}

const LOCKS: Record<string, Lock> = {
  // Swept to his right. Each lies over the one below it, like roof tiles, so its lower edge shows.
  crown: {
    path: [[0.036, 0.942, 0.068], [0.026, 0.9650, 0.060], [0.004, 0.9785, 0.045], [-0.018, 0.9810, 0.030], [-0.037, 0.9805, 0.014], [-0.0560, 0.9875, 0.002]],
    width: 0.042, narrow: 0.55, shaded: 0.3, settles: 0.62, rims: [[0.06, 0.85, 0.0050]], streaks: [[-0.1, 0.28, 0.75, 0.0044]],
  },
  flickB: {
    path: [[0.034, 0.940, 0.081], [0.020, 0.965, 0.087], [-0.008, 0.9765, 0.087], [-0.036, 0.9700, 0.077], [-0.060, 0.9605, 0.057], [-0.076, 0.963, 0.034], [-0.0855, 0.9757, 0.024]],
    width: 0.043, shaded: 0.30, settles: 0.70, rims: [[0.05, 0.85, 0.0050]], streaks: [[-0.15, 0.22, 0.66, 0.0046]],
  },
  flickA: {
    path: [[0.033, 0.932, 0.090], [0.018, 0.9535, 0.1025], [-0.010, 0.9610, 0.1085], [-0.036, 0.9530, 0.1060], [-0.066, 0.941, 0.091], [-0.090, 0.937, 0.068], [-0.104, 0.943, 0.056], [-0.1145, 0.955, 0.053]],
    width: 0.043, shaded: 0.46, settles: 0.78, rims: [[0.05, 0.85, 0.0052]], streaks: [[-0.2, 0.18, 0.52, 0.0048], [0.05, 0.50, 0.80, 0.0034]],
  },
  wing: {
    path: [[0.032, 0.930, 0.092], [0.014, 0.9410, 0.104], [-0.012, 0.9395, 0.1100], [-0.036, 0.9290, 0.1080], [-0.068, 0.916, 0.090], [-0.094, 0.904, 0.058], [-0.1115, 0.888, 0.034]],
    width: 0.036, shaded: 0.50, rims: [[0.05, 0.88, 0.0052], [0.10, 0.80, 0.0046, -1]], streaks: [[-0.2, 0.18, 0.55, 0.0048], [0.0, 0.56, 0.84, 0.0032]],
  },
  fringe: {
    path: [[0.030, 0.927, 0.093], [0.012, 0.930, 0.0995], [-0.012, 0.920, 0.1015], [-0.036, 0.908, 0.0995], [-0.062, 0.897, 0.086], [-0.090, 0.8925, 0.060]],
    width: 0.033, thick: 0.4, shaded: 0.45, rims: [[0.06, 0.86, 0.0050, -1]], streaks: [[-0.15, 0.25, 0.62, 0.0040]],
  },
  // The same flicks again, pointing forward and back. They grow out as the head turns to the side.
  flickA2: { path: [[0.004, 0.948, 0.050], [-0.012, 0.963, 0.080], [-0.026, 0.957, 0.105], [-0.037, 0.956, 0.122], [-0.045, 0.972, 0.139]], width: 0.042, twin: true },
  flickB2: { path: [[0.010, 0.955, 0.016], [-0.002, 0.978, 0.046], [-0.014, 0.979, 0.070], [-0.024, 0.981, 0.086], [-0.030, 0.997, 0.101]], width: 0.038, twin: true },
  crownD2: { path: [[0.030, 0.950, -0.020], [0.024, 0.976, 0.002], [0.018, 0.988, 0.022], [0.016, 1.004, 0.040]], width: 0.036, twin: true },
  crownC2: { path: [[0.030, 0.945, -0.045], [0.022, 0.970, -0.030], [0.016, 0.984, -0.012], [0.014, 1.005, 0.002]], width: 0.037, twin: true },
  spikeE2: { path: [[0.034, 0.935, -0.062], [0.026, 0.958, -0.054], [0.022, 0.972, -0.042], [0.020, 0.994, -0.030]], width: 0.036, twin: true },
  drop: { path: [[-0.022, 0.925, 0.088], [-0.036, 0.920, 0.108], [-0.046, 0.903, 0.116], [-0.052, 0.880, 0.114]], width: 0.032, twin: true },
  tuftF2: { path: [[0.035, 0.945, 0.000], [0.028, 0.955, -0.040], [0.024, 0.950, -0.072], [0.022, 0.938, -0.092], [0.022, 0.922, -0.106]], width: 0.042, twin: true },
  lockG2: { path: [[0.030, 0.935, -0.030], [0.022, 0.924, -0.066], [0.017, 0.905, -0.088], [0.015, 0.887, -0.097], [0.015, 0.870, -0.103]], width: 0.046, twin: true },
  tuftR2: { path: [[-0.030, 0.935, 0.000], [-0.052, 0.936, -0.034], [-0.065, 0.925, -0.056], [-0.0725, 0.910, -0.068], [-0.0805, 0.894, -0.0765]], width: 0.040, twin: true },
  lockR2: { path: [[-0.050, 0.905, -0.010], [-0.066, 0.895, -0.042], [-0.0725, 0.879, -0.060], [-0.0765, 0.865, -0.069], [-0.0835, 0.850, -0.0765]], width: 0.044, twin: true },
  // His left.
  temple: {
    path: [[0.049, 0.9250, 0.086], [0.0655, 0.918, 0.078], [0.0760, 0.900, 0.066], [0.0810, 0.880, 0.055], [0.083, 0.858, 0.046]],
    width: 0.031, thick: 0.42, shaded: 0.4, streaks: [[-0.1, 0.25, 0.7, 0.0038]],
  },
  lockG: {
    path: [[0.044, 0.928, 0.074], [0.066, 0.934, 0.056], [0.084, 0.922, 0.030], [0.0945, 0.904, 0.008], [0.102, 0.890, -0.006], [0.1105, 0.8795, -0.014]],
    width: 0.040, thick: 0.44, shaded: 0.38, rims: [[0.05, 0.85, 0.0042]], streaks: [[-0.2, 0.22, 0.7, 0.0042]],
  },
  tuftF: {
    path: [[0.042, 0.932, 0.066], [0.058, 0.948, 0.044], [0.076, 0.9465, 0.018], [0.091, 0.9405, -0.003], [0.100, 0.934, -0.013], [0.1055, 0.927, -0.018]],
    width: 0.034, thick: 0.5, shaded: 0.35, rims: [[0.05, 0.85, 0.0040]], streaks: [[-0.1, 0.25, 0.65, 0.0040]],
  },
  spikeE: { path: [[0.066, 0.938, 0.000], [0.0705, 0.950, -0.014], [0.0715, 0.963, -0.024], [0.0695, 0.976, -0.030]], width: 0.015, thick: 0.8, narrow: 0.15, shaded: 0 },
  cowlick: {
    path: [[0.040, 0.926, 0.078], [0.046, 0.948, 0.062], [0.046, 0.968, 0.046], [0.0385, 0.985, 0.038], [0.026, 0.9995, 0.033]],
    width: 0.036, thick: 0.6, face: [0, 0.2, 1], under: -1, shaded: 0.35, narrow: 0.3, rims: [[0.05, 0.85, 0.0050]], streaks: [[0.0, 0.2, 0.7, 0.0042]],
  },
  fang: {
    path: [[0.018, 0.931, 0.092], [0.004, 0.921, 0.0985], [-0.0075, 0.903, 0.1015], [-0.0155, 0.877, 0.1010]],
    width: 0.027, thick: 0.4, shaded: 0.4, narrow: 0.3, rims: [[0.1, 0.7, 0.0044]], casts: true,
  },
};

const MIDDLE = new THREE.Vector3(0, 0.885, 0.01);

const ease = (x: number, a: number, b: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export interface Hair {
  root: THREE.Group;
  /** The front and side drawings show the same flicks. No single lock can do both, so the side ones grow out with the turn of the head. */
  look(yaw: number): void;
}

export function buildHair(): Hair {
  const root = new THREE.Group();
  const look = { color: PALETTE.hair, shade: PALETTE.hairShade, light: PALETTE.hairLight, region: 'hair', edge: 0.0125, shadowAt: -0.99, inside: 0.4 } as const;
  const body = surface({ ...look, fold: 0.0085 }), quiet = surface({ ...look, fold: 'none' });
  const over = surface({ ...look, fold: 0.0085, casts: true }), shell = surface({ ...look, fold: 'none', casts: true });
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
  // The lower part at the back and round the ears is in shadow, with a zigzag edge.
  const position = cap.getAttribute('position');
  perVertex(cap, 'shadowMask', (i) => {
    const d = Math.abs((Math.atan2(position.getX(i), position.getZ(i) - 0.01) * 180) / Math.PI);
    return 0.5 + (SHADE_EDGE(d) - position.getY(i)) * 30;
  });
  root.add(new THREE.Mesh(seat(cap, JOINT.head), shell));
  // Streaks on the cap itself, for the back and his right.
  for (const [from, to, high, low, w] of CAP_STREAKS) {
    const s = strip((k, side) => {
      const half = (w / 2) * Math.sin(Math.PI * k) ** 0.75, d = from + (to - from) * k, y = high + (low - high) * k;
      const at = onSection(CAP, y, d + (side * half * 57.3) / 0.085);
      return { at, normal: at.clone().sub(MIDDLE).normalize() };
    });
    root.add(new THREE.Mesh(seat(s, JOINT.head), light));
  }
  const twins: { group: THREE.Group; pivot: THREE.Vector3 }[] = [], bows: { group: THREE.Group; pivot: number; low: number }[] = [];
  for (const lock of Object.values(LOCKS)) {
    const group = buildLock(lock, lock.twin ? quiet : lock.casts ? over : body, light);
    root.add(group);
    const [x, seen, z] = lock.path[0]!;
    if (lock.settles) bows.push({ group, pivot: (fromFront(seen, z) - JOINT.head[1]) * H, low: lock.settles });
    if (lock.twin) twins.push({ group, pivot: new THREE.Vector3(x, fromFront(seen, z), z).sub(new THREE.Vector3(...JOINT.head)).multiplyScalar(H) });
  }
  return {
    root,
    look(yaw) {
      const turn = Math.abs(((yaw + 540) % 360) - 180), grown = ease(turn, 14, 40) * (1 - ease(turn, 135, 165));
      for (const { group, pivot, low } of bows) {
        group.scale.y = 1 - (1 - low) * grown;
        group.position.y = pivot * (1 - group.scale.y);
      }
      for (const { group, pivot } of twins) {
        group.visible = grown > 0.02;
        group.scale.setScalar(Math.max(0.02, grown));
        group.position.copy(pivot).multiplyScalar(1 - group.scale.x);
      }
    },
  };
}

/** Height where the base brown turns to shadow brown, by degrees away from the front: uneven points, as if locks ended there. */
const SHADE_EDGE = through([
  [0, 0.86], [50, 0.862], [60, 0.880], [67, 0.872], [82, 0.912], [90, 0.882], [104, 0.918], [111, 0.874], [122, 0.902], [129, 0.862], [141, 0.896], [149, 0.852], [159, 0.880], [166, 0.846], [180, 0.888],
]);

/** From and to (degrees round the head), height at both ends, width. */
const CAP_STREAKS: readonly (readonly [number, number, number, number, number])[] = [
  [172, 176, 0.955, 0.900, 0.0036], [150, 160, 0.958, 0.905, 0.0036], [-168, -170, 0.950, 0.890, 0.0036], [-150, -158, 0.955, 0.895, 0.0036], [-128, -140, 0.950, 0.900, 0.0034],
  [128, 140, 0.950, 0.895, 0.0036], [108, 120, 0.945, 0.885, 0.0036],
];

function buildLock(lock: Lock, body: Surface, light: Surface): THREE.Group {
  const { path, width, thick = 0.5, face, under = 1, shaded = 0.4, narrow = 0.45, streaks = [], rims = [], root: atRoot = 0.5, twin } = lock;
  const group = new THREE.Group();
  const wide = (t: number): number => {
    const swell = atRoot + (1 - atRoot) * Math.sin(Math.min(1, t / Math.max(0.2, narrow)) * Math.PI / 2);
    const run = Math.max(0, (t - narrow) / (1 - narrow));
    return width * swell * Math.max(0.012, 1 - run ** 1.35);
  };
  const facing = face ? new THREE.Vector3(...face).normalize() : undefined;
  const r = ribbon({
    path: path.map(([x, seen, z]) => [x, fromFront(seen, z), z]), width: wide, thick: (t) => Math.max(0.0006, wide(t) * thick),
    out: (at) => facing ?? at.clone().sub(MIDDLE).multiply(new THREE.Vector3(1, 0.8, 1)),
  });
  const { along, across } = r.geometry.userData as { along: number[]; across: number[] };
  // The outline runs out to a point at the tip.
  perVertex(r.geometry, 'lineScale', (i) => Math.max(0.12, Math.min(1, ((1 - along[i]!) * r.length) / 0.026)));
  if (!twin) perVertex(r.geometry, 'shadowMask', (i) => 0.5 + (across[i]! * under - (1 - 2 * shaded)) * 3);
  r.geometry.userData = {};
  group.add(new THREE.Mesh(seat(r.geometry, JOINT.head), body));
  const metres = ({ at, normal }: OnForm) => ({ at: at.sub(new THREE.Vector3(...JOINT.head)).multiplyScalar(H), normal });
  for (const [v, from, to, w] of streaks) {
    const s = strip((k, side) => {
      const t = from + (to - from) * k, half = (w / 2) * Math.sin(Math.PI * k) ** 0.75;
      return r.on(t, v + (side * half * 2) / Math.max(0.004, wide(t)));
    });
    group.add(new THREE.Mesh(seat(s, JOINT.head), light));
  }
  for (const [from, to, w, edge = under] of rims) {
    group.add(inkLine(Array.from({ length: 33 }, (_, i) => metres(r.on(from + ((to - from) * i) / 32, 0.86 * edge))), { host: body, width: w * H, taper: [0.06, 0.55] }));
  }
  return group;
}
