import { curve, defineMove, type Side, type Vec3 } from '../engine/kit.ts';
import { ROUND, ballAt, handAt, scoop } from '../props/parts/juggling.ts';

/** The wrist on the scoop: it gives when a ball lands and flicks when one leaves. Degrees the fingers go up. */
const FLICK = curve([[-0.3, 0], [0, -4], [0.42, -9], [1, 15], [1.2, 18], [1.7, 0], [2, -4], [2.42, -9]]);

export default defineMove({
  id: 'juggle', says: 'juggles the balls: each hand sinks to catch and lifts to throw, eyes and head follow them over; for too much at once, keeping it all going', times: 1, whole: true, needs: 'free',
  length: () => 5,
  create({ seconds, loop, strength: k, prop }) {
    const rounds = loop ? Math.max(1, Math.round(seconds / ROUND)) : seconds / ROUND, count = Number(prop?.options.count ?? 3), first = Number(prop?.options.round ?? 0);
    const moving = prop?.moving.includes('swing');
    /** Which side of him the highest ball is on: -1 his right, 1 his left. */
    const watch = (round: number): number => {
      let sum = 0, all = 0.08;
      for (let i = 0; i < count; i++) {
        const { from, flies, share: t } = ballAt(round, i, count);
        if (!flies) continue;
        const w = (4 * t * (1 - t)) ** 5, x = Math.sin(Math.PI * (t - 0.5));
        sum += w * (from === 'R' ? x : -x);
        all += w;
      }
      return sum / all;
    };
    return (s) => {
      const round = first + (s * rounds) / seconds, at = (delay: number) => round - (delay * rounds) / seconds;
      const hand = (side: Side) => {
        const phase = handAt(round, side, count), m = side === 'L' ? 1 : -1, flick = FLICK(phase) * k;
        return { hold: 1, by: scoop(phase, side).map((v) => v * k) as Vec3, turn: [-0.5 * flick, 0, m * 0.8 * flick] as Vec3 };
      };
      // The body goes with the arms a little later: up on the side that throws, down where a ball lands.
      const lift = (side: Side, delay: number) => scoop(handAt(at(delay), side, count), side)[1] / 0.07, tilt = (delay: number) => (lift('L', delay) - lift('R', delay)) / 2, both = (delay: number) => (lift('L', delay) + lift('R', delay)) / 2;
      const eyes = watch(at(-0.02)), head = watch(at(0.10));
      return {
        ...(prop && moving ? { options: { [prop.name]: { round, swing: k } } } : {}),
        limbs: { handL: hand('L'), handR: hand('R') },
        shift: [-0.007 * k * tilt(0.06), 0.007 * k * both(0.05), 0],
        joints: {
          hips: [0, 0, -0.7 * k * tilt(0.08)], spine: [0, 0.8 * k * tilt(0.06), 1.1 * k * tilt(0.05)], chest: [-0.8 * k * both(0.04), 1.4 * k * tilt(0.05), 1.7 * k * tilt(0.03)],
          neck: [0, 2 * k * head, -1.2 * k * tilt(0.05)], head: [-1.5 * k * Math.abs(head), 5.5 * k * head, -2.2 * k * head - 0.8 * k * tilt(0.08)],
        },
        face: { gaze: [0.0052 * k * eyes, -0.0012 * k * eyes * eyes] },
      };
    };
  },
});
