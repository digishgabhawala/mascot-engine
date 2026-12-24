import { curve, defineMove, wrap } from '../engine/kit.ts';

/** One foot through a stride: heel off first, up and over, down with the heel, then flat until the next. */
const LIFT = curve([[0.04, 0], [0.25, 1], [0.46, 0]]), HEEL = curve([[0, 0], [0.12, 27], [0.30, 6], [0.42, 0]]);

export default defineMove({
  id: 'walkOnSpot', says: 'walks without leaving his place; for progress, on the way, a routine', times: 1, whole: true, needs: 'free',
  length: () => 4,
  create({ seconds, loop, strength: k }) {
    const strides = loop ? Math.max(1, Math.round(seconds / 1.05)) : seconds / 1.05;
    return (s) => {
      const at = (delay = 0) => (s * strides) / seconds - delay, a = 2 * Math.PI * at(), swing = (delay: number) => Math.sin(2 * Math.PI * (at(delay) - 0.02));
      const foot = (phase: number) => { const u = wrap(at() + phase, 1); return { by: [0, 0.135 * k * LIFT(u), 0.055 * k * LIFT(u)] as [number, number, number], turn: [HEEL(u) * k, 0, 0] as [number, number, number] }; };
      // Lowest just after a foot has come down, highest over the standing leg. The weight is over that leg.
      const bob = Math.cos(2 * a - 1.35), over = Math.sin(a - 0.15);
      return {
        limbs: { footL: foot(0), footR: foot(0.5) },
        shift: [-0.022 * k * over, -0.012 * k + 0.010 * k * bob, 0],
        joints: {
          hips: [0, 5 * k * swing(0.02), 2.6 * k * over], spine: [2.5 * k, 0, -2.4 * k * over], chest: [0.6 * k * Math.cos(2 * a - 2.0), -8.5 * k * swing(0.05), -1.2 * k * over],
          neck: [0, 2 * k * swing(0.05), 0.5 * k * over], head: [1.1 * k * Math.cos(2 * a - 2.5), 1.6 * k * swing(0.06), 0.9 * k * over],
          shoulderL: [9 * k + 20 * k * swing(0.04), 0, 1.5 * k], shoulderR: [9 * k - 20 * k * swing(0.04), 0, -1.5 * k],
          elbowL: [-24 * k + 11 * k * swing(0.10), 0, 0], elbowR: [-24 * k - 11 * k * swing(0.10), 0, 0], wristL: [6 * k * swing(0.17), 0, 0], wristR: [-6 * k * swing(0.17), 0, 0],
        },
      };
    };
  },
});
