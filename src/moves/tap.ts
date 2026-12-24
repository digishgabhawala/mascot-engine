import { curve, defineMove } from '../engine/kit.ts';

const EACH = 0.46, FIRST = 0.42, REST = 0.62;

export default defineMove({
  id: 'tap', says: 'the finger that touches a screen or board taps it, and a ring runs out from the spot; for one fact or number', times: 2, needs: 'touch',
  length: (times) => FIRST + times * EACH + REST,
  create({ side, times, strength: k, prop, face }) {
    const hits = Array.from({ length: times }, (_, i) => FIRST + i * EACH), hand = `hand${side}` as const, m = side === 'L' ? 1 : -1, end = hits.at(-1)!;
    // Off the surface gently, a little further just before the tap, down fast, and a moment of rest on it.
    const points: [number, number][] = [[0, 0]];
    hits.forEach((at, i) => points.push([at - 0.15, i ? 0.72 : 1], [at - 0.05, i ? 0.44 : 0.62], [at, 0], [at + 0.09, 0]));
    const off = curve(points), push = curve(hits.flatMap((at, i): [number, number][] => [...(i ? [] : [[0, 0] as [number, number]]), [at - 0.10, -0.6], [at + 0.06, 1], [at + 0.24, i < times - 1 ? 0.2 : 0]]));
    const nod = curve([[0.05, 0], [FIRST - 0.05, -0.5], ...hits.flatMap((at, i): [number, number][] => [[at + 0.09, 1 - i * 0.3], [at + 0.30, i < times - 1 ? 0 : -0.35]]), [end + 0.60, 0]]);
    const pleased = curve([[end + 0.05, 0], [end + 0.22, 1], [end + 0.42, 1], [end + REST, 0]]), smile = face('smile');
    return (s) => {
      const hit = hits.findLast((at) => s >= at);
      return {
        // The finger lifts from the wrist: the tip goes up and back, the wrist hardly moves.
        limbs: { [hand]: { by: [0, 0.026 * k * off(s), 0.040 * k * off(s)], turn: [13 * k * off(s), 0, 0] } },
        joints: { chest: [0.5 * k * push(s), -m * 1.3 * k * push(s), 0], neck: [0.8 * k * nod(s), 0, 0], head: [2.4 * k * nod(s), 0, 0] },
        face: { ...(smile ? { to: smile, share: pleased(s) } : {}), brows: 0.0035 * k * pleased(s) },
        ...(prop?.moving.includes('pulse') && hit !== undefined ? { options: { [prop.name]: { pulse: Math.min(1, (s - hit) / 0.42), pulseAt: prop.at } } } : {}),
      };
    };
  },
});
