import * as THREE from 'three';
import { z } from '../../engine/kit.ts';
import { block, solid, type Field } from '../../shapes/index.ts';
import { behaviour } from './behaviour.ts';

/** 1 in the middle, 0 at `far` and beyond. */
const hill = (x: number, far: number): number => Math.max(0, 1 - (x / far) ** 2);

/** The two pads of an armchair whose seat is 0.31 m high. */
const SHAPE = {
  /** Thick, a little wrapped round, higher in the middle, leaning. */
  back: () => {
    const pad: Field = block([0, 0, 0], [0.64, 0.74, 0.150], 0.070), lean = 0.16;
    return solid((x, y, zed) => {
      const h = y - 0.60, puff = 0.016 * hill(x, 0.30) * hill(h, 0.36);
      return pad(x, h - 0.045 * hill(x, 0.32) * Math.max(0, h / 0.37), zed + 0.190 + h * lean - 0.62 * x * x + (zed > -0.190 - h * lean ? -puff : 0));
    }, { min: [-0.36, 0.18, -0.46], max: [0.36, 1.06, 0.06], cell: 0.012 });
  },
  /** Puffed up in the middle, above and below. */
  seat: () => {
    const pad: Field = block([0, 0, 0], [0.525, 0.120, 0.490], 0.042), middle = 0.31 - 0.066;
    return solid((x, y, zed) => pad(x, y - middle - 0.008 * hill(x, 0.26) * hill(zed - 0.030, 0.25) * Math.sign(y - 0.31 + 0.066), zed - 0.036), { min: [-0.29, 0.16, -0.25], max: [0.29, 0.34, 0.35], cell: 0.011 });
  },
};

export default behaviour({
  says: 'A soft pad of an armchair, its back or its seat. Name it, and lines, patches and buttons can lie on it.',
  settings: z.strictObject({ shape: z.enum(['back', 'seat']), look: z.string() }),
  looks: ['look'],
  create({ shape, look: cloth }, { look }) {
    const solid = SHAPE[shape]();
    return { root: new THREE.Mesh(solid, look(cloth)), solid };
  },
});
