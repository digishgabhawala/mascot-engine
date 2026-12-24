import * as THREE from 'three';
import { defineProp, surface, z } from '../engine/kit.ts';
import { extrude } from '../shapes/index.ts';
import { TONE, footShadow, marker, mix, plate, slab, solidOf } from './parts/looks.ts';

/** Desk with a thick wooden top. Its middle is at the origin and Dev stands on its -Z side. */
export default defineProp({
  id: 'desk',
  options: z.strictObject({
    /** Top of the desk: 0.72 to stand at, 0.61 to sit at. */
    height: z.number().min(0.4).max(1.1).default(0.72),
    width: z.number().min(0.6).max(2.4).default(1.3),
    depth: z.number().min(0.4).max(0.9).default(0.6),
    wood: z.enum(['oak', 'walnut', 'birch', 'pale']).default('oak'),
    /** Slim metal frame, or wooden sides with drawers. */
    legs: z.enum(['frame', 'drawers']).default('frame'),
  }),
  create({ height, width, depth, wood, legs }) {
    const root = new THREE.Group(), thick = 0.055, under = height - thick;
    // The rim is darker than the top, with a line between, so the thickness shows from every side.
    const [light, dark] = TONE[wood], shape = plate(width, depth, 0.03), rim = surface({ color: mix(light, dark, 0.55), shade: dark, region: 'desk rim', edge: 0.006, shadowAt: 0.1 });
    root.add(new THREE.Mesh(extrude(shape, thick, 0.002).rotateX(-Math.PI / 2), rim).translateY(height - thick / 2));
    root.add(new THREE.Mesh(new THREE.ShapeGeometry(plate(width - 0.004, depth - 0.004, 0.028), 24).rotateX(-Math.PI / 2).translate(0, height + 0.0002, 0), solidOf(wood, 'desk top', { layer: 1, edge: 0.006, shadowAt: -1 })));
    if (legs === 'frame') {
      const metal = solidOf('slate', 'desk legs'), x = width / 2 - 0.10, z = depth / 2 - 0.05;
      for (const side of [-1, 1]) {
        for (const end of [-1, 1]) root.add(slab([0.045, under, 0.045], [side * x, under / 2, end * z], metal, { lines: false }));
        root.add(slab([0.045, 0.045, z * 2], [side * x, under - 0.022, 0], metal, { lines: false }));
      }
      root.add(footShadow(plate(width - 0.06, depth, 0.05), [0, 0], 0.13));
    } else {
      const side = solidOf(wood, 'desk sides', { shadowAt: 0.55 }), knob = solidOf('cream', 'knobs', { edge: 'fine' });
      root.add(slab([0.05, under, depth - 0.06], [-width / 2 + 0.07, under / 2, 0], side, { lines: false }));
      const w = 0.36, x = width / 2 - 0.045 - w / 2;
      root.add(slab([w, under, depth - 0.06], [x, under / 2, 0], side, { lines: false }));
      for (const [k, share] of [[0, 0.24], [1, 0.24], [2, 0.42]] as const) {
        const y = under - 0.03 - under * [0.13, 0.39, 0.74][k]!;
        for (const face of [-1, 1]) {
          root.add(slab([w - 0.05, under * share, 0.016], [x, y, face * (depth / 2 - 0.026)], solidOf(wood, `drawer ${k}`, { edge: 0.005 }), { lines: false }));
          root.add(slab([0.09, 0.018, 0.02], [x, y + under * share * 0.18, face * (depth / 2 - 0.012)], knob, { lines: false }));
        }
      }
      root.add(slab([width - 0.5, 0.10, 0.02], [-0.16, under - 0.05, 0], side, { lines: false }));
      root.add(footShadow(plate(width - 0.02, depth + 0.02, 0.05), [0, 0], 0.16));
    }
    return { root, top: height, contacts: { edge: { at: marker(root, [0, height, -depth / 2 + 0.06], [-90, 0]), area: [width / 2 - 0.1, 0.03] } } };
  },
});
