import * as THREE from 'three';
import { defineProp, surface } from '../engine/kit.ts';
import { roundedBox, tube } from '../shapes/index.ts';

type P = readonly [number, number, number];

/** Thickness of the cable, in metres, and height of the table top it lies on. */
const R = 0.0105, TABLE = 0.74;

/** Where the two raised ends pass through his fists: use these as `reach` targets for the hands. */
export const CABLE_GRIPS = { R: [-0.075, 1.045, 0.475], L: [0.120, 0.930, 0.430] } as const satisfies Record<'L' | 'R', P>;

/** One loop of the coil: an uneven ring at a height above the table. Rings lie on each other, a full thickness apart. */
function ring([x, z]: readonly [number, number], wide: number, deep: number, turn: number, height: number): P[] {
  return Array.from({ length: 17 }, (_, i) => { // laps over its own start, so no seam shows
    const a = (i / 14) * Math.PI * 2, uneven = 1 + 0.07 * Math.sin(2 * a + turn) + 0.04 * Math.cos(3 * a);
    const u = Math.cos(a) * wide * uneven, v = Math.sin(a) * deep * uneven, c = Math.cos(turn), s = Math.sin(turn);
    return [x + u * c - v * s, TABLE + R + height, z + u * s + v * c];
  });
}

/** Two cables in one tangle. One end of each is in his hands, the others lie on the table. */
export default defineProp({
  id: 'dev-cable',
  create() {
    const root = new THREE.Group();
    // Every length of cable is a region of its own, so there is a line wherever two cross, however close they lie.
    let count = 0;
    const rubber = () => surface({ color: '#dcdedd', shade: '#a9a6a3', region: `cable-${count++}`, edge: 'medium', fold: 'medium', shadowAt: 0.05 });
    const coil = [ring([0.000, 0.590], 0.185, 0.140, 0.25, 0), ring([0.040, 0.575], 0.150, 0.115, -0.45, 0.022), ring([-0.035, 0.590], 0.140, 0.105, 0.8, 0.044)];
    for (const points of coil) root.add(new THREE.Mesh(tube(points, R, { segments: 190 }), rubber()));
    const shell = surface({ color: '#8f959d', shade: '#686d75', region: 'plug', edge: 'medium', fold: 'fine' });
    const gold = surface({ color: '#e6b94a', shade: '#b0862c', region: 'pins', edge: 'fine' });

    const strand = (points: readonly P[]) => {
      const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, 'centripetal');
      root.add(new THREE.Mesh(tube(curve, R, { segments: points.length * 12, sides: 16 }), rubber()));
      for (const end of [0, 1] as const) {
        const plug = new THREE.Group(), out = curve.getTangentAt(end).multiplyScalar(end ? 1 : -1);
        const sleeve = new THREE.Mesh(tube([[0, -0.006, 0], [0, 0.020, 0]], R * 1.25, { segments: 4 }), shell);
        const body = new THREE.Mesh(roundedBox(0.036, 0.046, 0.020, 0.004), shell), tip = new THREE.Mesh(roundedBox(0.027, 0.022, 0.012, 0.002), gold);
        body.position.y = 0.038;
        tip.position.y = 0.070;
        plug.add(sleeve, body, tip);
        plug.position.copy(curve.getPointAt(end));
        // The flat side of a lying plug faces up; that of a raised one faces forward.
        const flat = Math.abs(out.y) < 0.6 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0.75, 0, 0.66);
        const across = out.clone().cross(flat).normalize();
        plug.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(across, out, across.clone().cross(out)));
        root.add(plug);
      }
    };
    const { R: right, L: left } = CABLE_GRIPS;
    const low = TABLE + R;
    strand([
      [-0.385, low + 0.002, 0.760], [-0.320, low, 0.735], [-0.255, low + 0.020, 0.700], [-0.185, low + 0.066, 0.660], [-0.080, low + 0.068, 0.675], [0.050, low + 0.068, 0.690], [0.125, low + 0.068, 0.630],
      [0.110, low + 0.068, 0.545], [0.020, low + 0.068, 0.500], [-0.060, low + 0.078, 0.505], [-0.092, 0.865, 0.510], [-0.084, 0.950, 0.487],
      [right[0], right[1] - 0.045, right[2] + 0.002], right, [right[0] - 0.002, right[1] + 0.050, right[2] + 0.004], [-0.092, 1.150, 0.500], [-0.135, 1.215, 0.540],
    ]);
    strand([
      [0.375, low + 0.002, 0.790], [0.310, low, 0.745], [0.250, low + 0.022, 0.700], [0.175, low + 0.080, 0.640], [0.085, low + 0.090, 0.600], [0.040, low + 0.091, 0.545], [0.065, low + 0.094, 0.485],
      [0.112, 0.865, 0.447], [left[0], left[1] - 0.030, left[2] + 0.002], left, [left[0], left[1] + 0.045, left[2] + 0.004], [0.128, 1.010, 0.452], [0.150, 1.060, 0.485],
    ]);
    return { root };
  },
});
