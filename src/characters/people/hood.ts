import * as THREE from 'three';
import { surface } from '../../engine/kit.ts';
import { SurfaceProjector, blend, chain, cut, egg, solid, stick, type Field } from '../../shapes/index.ts';
import { ease, perVertex, type P3 } from './form.ts';
import type { HoodSheet, TopSheet } from './sheet.ts';
import { H } from './size.ts';

/** A hood that lies down: a soft roll round the neck and a bag on the back, in the space of somebody who stands, in shares of the height. */
export function hoodOf({ roll, thick, bag: [at, size], cord }: HoodSheet, { tone }: TopSheet): (THREE.Mesh | THREE.LineSegments)[] {
  const half = chain(roll, thick, 0.006), neck = stick([0, 0.66, 0], [0, 0.82, 0.010], 0.0445, 0.0430);
  const whole: Field = blend(0.024, (x, y, z) => half(Math.abs(x), y, z), egg(at, size), egg([0, at[1] - size[1] * 0.62, at[2] - 0.002], [size[0] * 0.55, size[1] * 0.62, size[2] * 0.85]));
  // The mouth of the bag, open at the top.
  const mouth = egg([0, at[1] + size[1] * 1.02, at[2] + 0.004], [size[0] * 0.66, 0.030, size[2] * 0.52]);
  const shape = solid(cut(cut(whole, neck, 0.004), mouth, 0.006), { min: [-0.115, 0.545, -0.135], max: [0.115, 0.760, 0.100], cell: 0.0036 });
  const position = shape.getAttribute('position'), normal = shape.getAttribute('normal');
  // Dark on the inside, and below on the bag.
  perVertex(shape, 'shadowMask', (i) => {
    const y = position.getY(i), z = position.getZ(i), x = Math.abs(position.getX(i));
    const under = ease(-normal.getY(i), 0.25, 0.60) * ease(z, 0.02, -0.03), inside = mouth(x, y, z) < 0.004 ? 1 : 0;
    return Math.max(under, inside);
  });
  const host = surface({ ...tone, region: 'hood', edge: 'heavy', fold: 'heavy', casts: true, shadowAt: 0.1 });
  const back = new SurfaceProjector(shape, { facing: 180 });
  const seam = back.stroke([[0, at[1] + size[1] * 0.55], [0, at[1]], [0, at[1] - size[1] * 1.05]], { host, width: 0.0030 * H, taper: [0.2, 0.4] });
  const string = surface({ ...cord, region: 'cord', edge: 'fine', outline: 'fine', shadowAt: -0.3 });
  const end = roll.at(-1)!, cords = [1, -1].map((s) => {
    const down: P3[] = [[end[0] * s * 0.95, end[1] + 0.002, end[2] + 0.008], [(end[0] + 0.004) * s, end[1] - 0.030, end[2] + 0.0185], [(end[0] + 0.003 + 0.003 * s) * s, end[1] - 0.072 - 0.006 * s, end[2] + 0.0255]];
    const tip = down[2]!;
    return new THREE.Mesh(solid(blend(0.001, chain(down, [0.0040, 0.0040, 0.0040], 0.001), stick(tip, [tip[0], tip[1] - 0.011, tip[2] + 0.001], 0.0052)), {
      min: [Math.min(...down.map((p) => p[0])) - 0.008, tip[1] - 0.018, end[2]], max: [Math.max(...down.map((p) => p[0])) + 0.008, end[1] + 0.008, tip[2] + 0.009], cell: 0.0012,
    }), string);
  });
  return [new THREE.Mesh(shape, host), seam, ...cords];
}
