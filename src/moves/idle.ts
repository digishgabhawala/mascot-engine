import { curve, defineMove } from '../engine/kit.ts';

/** More than the life every figure has: the weight goes over to one leg, he looks aside, and comes back. */
export default defineMove({
  id: 'idle', says: 'shifts his weight, looks aside for a moment and comes back; for calm pictures', times: 1,
  length: () => 3.2,
  create({ strength: k, side, sits }) {
    const m = side === 'L' ? 1 : -1;
    const over = curve([[0, 0], [0.75, 1], [2.1, 1.08], [3.0, 0]]), chest = curve([[0.12, 0], [0.95, 1], [2.25, 1.05], [3.15, 0]]);
    const eyes = curve([[0.55, 0], [0.68, 1], [2.05, 1], [2.18, 0]]), head = curve([[0.60, 0], [0.80, -0.08], [1.25, 1], [2.15, 1.04], [2.75, 0]]);
    return (s) => ({
      shift: sits ? [0, 0, 0] : [m * 0.022 * k * over(s), 0, 0],
      joints: {
        hips: sits ? [0, 0, 0] : [0, 0, m * 1.8 * k * over(s)], spine: [0, 0, -m * 2.6 * k * chest(s)], chest: [0, m * 2 * k * chest(s), -m * 0.6 * k * chest(s)],
        neck: [0, m * 2.5 * k * head(s), 0], head: [1.5 * k * head(s), m * 7 * k * head(s), m * 1.5 * k * chest(s)],
      },
      face: { gaze: [m * 0.0048 * k * (eyes(s) - 0.55 * head(s)), 0] },
    });
  },
});
