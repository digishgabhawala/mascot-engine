import * as THREE from 'three';
import { paintShadow, surface } from '../../engine/kit.ts';
import { SurfaceProjector, blend, block, chain, cut, egg, overlap, solid, stick, type Field } from '../../shapes/index.ts';
import { ease, through } from './form.ts';
import type { Sheet, ShoeSheet } from './sheet.ts';
import { BONE, H, JOINT } from './size.ts';

/** The floor, seen from the ankle. */
const FLOOR = -(JOINT.hip[1] - BONE.thigh - BONE.shin);

/** What is on a foot: toe to the front, ankle at the origin. The same for both. */
export const buildShoe = (sheet: ShoeSheet, skin: Sheet['skin']): THREE.Mesh[] => ({ 'slip-on': slipOn, trainer, flat, 'lace-up': laceUp })[sheet.kind](sheet, skin);

/** Outline of a sole from above: two circles joined, `wider` than a foot. */
const outline = (wider = 0) => (x: number, z: number): number => {
  const a = -0.0125, b = 0.0660, t = Math.max(0, Math.min(1, (z - a) / (b - a)));
  return Math.hypot(x, z - (a + (b - a) * t)) - (0.0272 + 0.0026 * t + wider);
};
/** A flat body with that outline and round edges, between two heights. */
const slab = (around: (x: number, z: number) => number, low: number, high: number, r: number): Field => (x, y, z) => {
  const d = around(x, z), e = Math.abs(y - (low + high) / 2) - (high - low) / 2;
  return Math.min(Math.max(d + r, e + r), 0) + Math.hypot(Math.max(d + r, 0), Math.max(e + r, 0)) - r;
};
const box = { min: [-0.04, FLOOR - 0.006, -0.05], max: [0.04, 0.042, 0.104], cell: 0.0026 } as const;
/** The heel lies in the shade of the trouser leg. */
const shaded = (geometry: THREE.BufferGeometry) => paintShadow(geometry, (at) => 0.5 + (0.017 - at.z - 0.9 * Math.max(0, at.y - FLOOR - 0.022)) * 60);

/** Dark upper on a flat sole. */
function slipOn({ upper: cloth, sole: rubber }: ShoeSheet): THREE.Mesh[] {
  const floor = FLOOR, top = floor + 0.0115, flat = outline();
  // The low rim of the upper follows the sole all the way round, so the line between them stays even.
  const rand: Field = (x, y, z) => {
    const r = 0.007, d = flat(x, z) + 0.0024 + r, e = Math.abs(y - top) - 0.011 + r;
    return Math.min(Math.max(d, e), 0) + Math.hypot(Math.max(d, 0), Math.max(e, 0)) - r;
  };
  const upper: Field = cut(
    blend(0.016,
      stick([0, -0.009, -0.007], [0, -0.024, -0.011], 0.0222, 0.0226),
      chain([[0, -0.017, 0.002], [0, floor + 0.0200, 0.040], [0, floor + 0.0155, 0.066]], [0.0215, 0.0185, 0.0165], 0.006),
      rand,
      egg([0, floor + 0.0125, 0.064], [0.0275, 0.0200, 0.0315])),
    block([0, top - 0.05, 0], [0.3, 0.1, 0.4]), 0.0015);
  const leather = solid(upper, box);
  shaded(leather);
  return [
    new THREE.Mesh(leather.scale(H, H, H), surface({ ...cloth, region: 'shoe', edge: 'medium', shadowAt: 0.2 })),
    new THREE.Mesh(solid(slab(flat, floor, top, 0.0025), box).scale(H, H, H), surface({ ...rubber, region: 'sole', edge: 'medium', shadowAt: 0.3 })),
  ];
}

/** Thick sole that rises at the toe, a toe cap, a padded collar and laces. */
function trainer({ upper: cloth, sole: rubber }: ShoeSheet): THREE.Mesh[] {
  const top = FLOOR + 0.0150, round = outline(0.0022);
  const upper: Field = cut(
    blend(0.014,
      stick([0, -0.002, -0.008], [0, -0.026, -0.012], 0.0262, 0.0255),
      chain([[0, -0.014, 0.006], [0, FLOOR + 0.0270, 0.042], [0, FLOOR + 0.0205, 0.066]], [0.0240, 0.0200, 0.0180], 0.006),
      slab((x, z) => round(x, z) + 0.0030, FLOOR + 0.004, FLOOR + 0.027, 0.008),
      egg([0, FLOOR + 0.0160, 0.064], [0.0285, 0.0225, 0.0320])),
    block([0, top - 0.05, 0], [0.3, 0.1, 0.4]), 0.0015);
  const leather = solid(upper, box), host = surface({ ...cloth, region: 'shoe', edge: 'medium', shadowAt: 0.12 });
  shaded(leather);
  const shoe = new THREE.Mesh(leather.scale(H, H, H), host), on = (facing: number) => new SurfaceProjector(leather, { facing });
  const line = (from: SurfaceProjector, points: readonly (readonly [number, number])[], width = 0.0030) =>
    shoe.add(from.stroke(points.map(([x, y]) => [x * H, (FLOOR + y) * H] as const), { host, width: width * H, taper: [0.15, 0.15], layer: 2 }));
  // Laces across the instep, and the edge of the toe cap, which runs round to the sides.
  const ahead = on(0);
  for (const [y, w] of [[0.0395, 0.0125], [0.0465, 0.0120], [0.0535, 0.0110]] as const) line(ahead, [[-w, y + 0.0015], [0, y - 0.0015], [w, y + 0.0015]], 0.0040);
  for (const s of [1, -1]) {
    const aside = on(90 * s);
    line(aside, [[-0.058 * s, 0.0345], [-0.054 * s, 0.026], [-0.056 * s, 0.0165]]);
    line(aside, [[-0.022 * s, 0.0165], [-0.014 * s, 0.030], [-0.010 * s, 0.044]]);
    line(aside, [[0.012 * s, 0.0165], [0.004 * s, 0.032], [0.000 * s, 0.050]]);
  }
  return [shoe, new THREE.Mesh(solid(slab(round, FLOOR, top, 0.0040), box).scale(H, H, H), surface({ ...rubber, region: 'sole', edge: 'medium', shadowAt: 0.3 }))];
}

/** A leather shoe: a slim sole with a heel, a seam across the toes, and laces over the instep. */
function laceUp({ upper: cloth, sole: rubber }: ShoeSheet): THREE.Mesh[] {
  const floor = FLOOR, top = floor + 0.0125, round = outline(-0.0006);
  const upper: Field = cut(
    blend(0.014,
      stick([0, -0.006, -0.007], [0, -0.024, -0.011], 0.0226, 0.0226),
      chain([[0, -0.016, 0.004], [0, floor + 0.0225, 0.040], [0, floor + 0.0170, 0.070]], [0.0212, 0.0180, 0.0155], 0.006),
      slab((x, z) => round(x, z) + 0.0022, floor + 0.004, floor + 0.024, 0.008),
      egg([0, floor + 0.0145, 0.070], [0.0250, 0.0185, 0.0300])),
    block([0, top - 0.05, 0], [0.3, 0.1, 0.4]), 0.0015);
  const leather = solid(upper, box), host = surface({ ...cloth, region: 'shoe', edge: 'medium', shadowAt: 0.15 });
  shaded(leather);
  const shoe = new THREE.Mesh(leather.scale(H, H, H), host), ahead = new SurfaceProjector(leather);
  const line = (from: SurfaceProjector, points: readonly (readonly [number, number])[], width = 0.0028) =>
    shoe.add(from.stroke(points.map(([x, y]) => [x * H, (FLOOR + y) * H] as const), { host, width: width * H, taper: [0.15, 0.15], layer: 2 }));
  for (const [y, w] of [[0.0415, 0.0085], [0.0485, 0.0082], [0.0555, 0.0078]] as const) line(ahead, [[-w, y + 0.0012], [0, y - 0.0012], [w, y + 0.0012]], 0.0036);
  for (const s of [1, -1]) {
    const aside = new SurfaceProjector(leather, { facing: 90 * s });
    line(aside, [[-0.066 * s, 0.0345], [-0.061 * s, 0.026], [-0.062 * s, 0.0140]]);
    line(aside, [[-0.030 * s, 0.0430], [-0.018 * s, 0.0300], [-0.004 * s, 0.0250], [0.014 * s, 0.0140]]);
  }
  // The sole is thin in front and has a heel behind, so there is a gap of light between the two.
  const sole: Field = blend(0.001, slab(round, floor + 0.0062, top, 0.0022), overlap(slab(round, floor, top, 0.0022), (_x, _y, z) => Math.min(z + 0.004, 0.024 - z), 0.002));
  return [shoe, new THREE.Mesh(solid(sole, box).scale(H, H, H), surface({ ...rubber, region: 'sole', edge: 'medium', shadowAt: 0.3 }))];
}

/** A thin shoe cut low: it covers the toes, a rim round the foot and the heel. */
function flat({ upper: cloth, sole: rubber }: ShoeSheet, skin: Sheet['skin']): THREE.Mesh[] {
  const top = FLOOR + 0.0055, slim = outline(-0.0045);
  const foot = (more: number): Field => blend(0.016,
    stick([0, 0.006, -0.006], [0, -0.030, -0.010], 0.0150 + more, 0.0188 + more),
    chain([[0, -0.016, 0.004], [0, FLOOR + 0.0185, 0.038], [0, FLOOR + 0.0125, 0.064]], [0.0165 + more, 0.0150 + more, 0.0125 + more], 0.006),
    slab((x, z) => slim(x, z) + 0.0030 - more, FLOOR + 0.002, FLOOR + 0.0195, 0.007));
  // Height of its edge, from the heel to the toes.
  const edge = through([[-0.042, 0.0330], [-0.026, 0.0290], [-0.008, 0.0200], [0.020, 0.0160], [0.040, 0.0175], [0.052, 0.0260], [0.060, 0.0450]]);
  const leather = solid(overlap(cut(foot(0.0026), block([0, top - 0.05, 0], [0.3, 0.1, 0.4]), 0.001), (_x, y, z) => y - FLOOR - edge(z), 0.0015), box), bare = solid(foot(0), box);
  paintShadow(bare, (at) => 0.5 + Math.max((0.003 - at.z - 0.8 * Math.max(0, at.y - FLOOR - 0.03)) * 50, ease(at.y, 0.004, 0.010) - 0.5));
  return [
    new THREE.Mesh(bare.scale(H, H, H), surface({ ...skin, region: 'foot', edge: 'heavy', shadowAt: 0.1 })),
    new THREE.Mesh(leather.scale(H, H, H), surface({ ...cloth, region: 'shoe', edge: 'medium', shadowAt: 0.1 })),
    new THREE.Mesh(solid(slab(slim, FLOOR, top, 0.0020), box).scale(H, H, H), surface({ ...rubber, region: 'sole', edge: 'medium', shadowAt: 0.3 })),
  ];
}
