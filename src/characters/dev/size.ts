import * as THREE from 'three';
import type { RigPlan, Vec3 } from '../../engine/kit.ts';

/** Dev's height in metres. Every number in this folder is a share of it unless it says metres. */
export const H = 1.75;

/**
 * Heights in `docs/dev-style-spec.md` were read off a drawing. The standard picture is taken from 12
 * degrees above and a few metres away, so a nearer point looks lower and the head looks larger.
 * This gives the height in space that shows up at `seen` in that picture, for a point `z` to the front.
 */
export function fromFront(seen: number, z = 0): number {
  const cos = 0.9781, sin = 0.2079, away = 3.4, across = -0.1488 + 0.2974 * seen;
  return 0.5 + (across * (away - z * cos) + z * sin) / (cos + across * sin);
}
/** The same for widths: the head is a little smaller in space than it looks. */
export const HEAD_SCALE = [0.967, 1, 0.985] as const;

/** Rest places of the joints. */
export const JOINT = {
  hips: [0, 0.363, 0], spine: [0, 0.427, 0], chest: [0, 0.534, 0], neck: [0, 0.700, 0], head: [0, 0.757, 0],
  shoulder: [0.1250, 0.6480, -0.02], hip: [0.054, 0.345, -0.004],
} as const satisfies Record<string, Vec3>;
export const BONE = { upperArm: 0.164, forearm: 0.128, thigh: 0.146, shin: 0.147 } as const;

const metres = ([x, y, z]: readonly [number, number, number]): Vec3 => [x * H, y * H, z * H];
export const PLAN: RigPlan = {
  hips: metres(JOINT.hips), spine: metres(JOINT.spine), chest: metres(JOINT.chest), neck: metres(JOINT.neck), head: metres(JOINT.head),
  shoulder: metres(JOINT.shoulder), hip: metres(JOINT.hip),
  upperArm: BONE.upperArm * H, forearm: BONE.forearm * H, thigh: BONE.thigh * H, shin: BONE.shin * H,
};

/** Shapes are modelled standing, in shares of the height; this puts one in metres into a joint's space. */
export function seat<T extends THREE.BufferGeometry>(geometry: T, joint: readonly [number, number, number] = [0, 0, 0]): T {
  geometry.translate(-joint[0], -joint[1], -joint[2]).scale(H, H, H);
  return geometry;
}

export const PALETTE = {
  skin: '#fac28f', skinShade: '#d38663', skinLight: '#ffdfb0',
  hair: '#362d25', hairShade: '#1e1915', hairLight: '#675545',
  shirt: '#439a59', shirtShade: '#347348', shirtLight: '#7cc787',
  trousers: '#5c5b5b', trousersShade: '#454344', trousersLight: '#7d7b7b',
  shoe: '#474648', shoeShade: '#383738', shoeLight: '#6b696c',
  sole: '#444444', soleShade: '#343334',
  black: '#010101', frameLight: '#8c8782', white: '#fefefe', lens: '#fcca98', glass: '#e4f3f9', iris: '#43352b', lid: '#eba877', tongue: '#ce4345',
} as const;
