import { curve, defineMove } from '../engine/kit.ts';

export default defineMove({
  id: 'sip', says: 'lifts the mug, drinks with his eyes shut, lowers it and is content; for a break, calm after work', times: 1, needs: 'drink',
  length: () => 3.5,
  create({ side, strength: k, face, prop }) {
    const hand = `hand${side}` as const, m = side === 'L' ? 1 : -1;
    // Down a little first; slower and slower towards the lips; then down in one go with a soft end.
    const lift = curve([[0.16, 0], [1.10, 1], [1.96, 1], [2.94, 0]]), cool = curve([[0.18, 1], [0.50, 0], [2.75, 0], [3.35, 1]]);
    const dip = curve([[0, 0], [0.20, -1], [0.55, 0], [2.60, 0], [2.95, -0.8], [3.35, 0]]);
    const tip = curve([[0.95, 0], [1.42, 26], [1.72, 33], [1.92, 30], [2.14, 0]]);
    // The head comes to meet the cup, goes back with it, and sinks a little afterwards.
    const head = curve([[0.10, 0], [0.42, 5], [0.98, 6], [1.62, -6], [1.92, -5], [2.35, 3.5], [2.85, 3], [3.45, 0]]), neck = curve([[0.05, 0], [0.90, 2.5], [1.55, -3], [1.88, -2.5], [2.40, 1], [3.30, 0]]);
    const look = curve([[0.02, 0], [0.12, 1], [0.86, 1], [1.02, 0]]), lids = curve([[0.80, 1], [1.12, 0.45], [1.30, 0], [2.62, 0], [2.90, 1]]);
    const body = curve([[0.10, 0], [1.05, 1], [1.95, 1.1], [2.70, 0]]), sigh = curve([[1.95, 0], [2.35, 1], [2.75, -0.6], [3.40, 0]]);
    const good = curve([[2.02, 0], [2.30, 1], [3.05, 1], [3.45, 0]]), smile = face('smile');
    return (s) => ({
      limbs: { [hand]: { sip: { share: lift(s), tip: tip(s) } } },
      joints: {
        [`elbow${side}`]: [-3 * k * dip(s), 0, 0], [`shoulder${side}`]: [2 * k * dip(s), 0, m * 9 * lift(s)],
        spine: [-1.2 * k * body(s), 0, 0], chest: [-0.8 * k * body(s) + 1.2 * k * sigh(s), m * 2 * k * body(s), 0], neck: [neck(s), 0, 0], head: [head(s), m * 1.5 * body(s), -m * 2.5 * k * good(s)],
      },
      // Steam in front of his face would look like marks on it.
      ...(prop?.moving.includes('heat') ? { options: { [prop.name]: { heat: cool(s) } } } : {}),
      stretch: { chest: 1 + 0.016 * k * sigh(s) },
      face: { ...(smile ? { to: smile, share: good(s) } : {}), lids: lids(s), gaze: [m * 0.0012 * look(s), -0.0042 * look(s)], brows: 0.0035 * k * (body(s) * 0.5 + good(s)) },
    });
  },
});
