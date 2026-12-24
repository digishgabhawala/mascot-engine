import { curve, defineMove } from '../engine/kit.ts';

export default defineMove({
  id: 'lever', says: 'moves the lever or dial he holds to the other side, watches the needle follow, and moves it back; for a trade-off, control, a careful change', times: 1, needs: 'touch',
  length: () => 3.5,
  create({ side, strength: k, prop, face }) {
    const from = Number(prop?.options.value ?? 0.7), to = Math.max(0.05, Math.min(0.95, from + (from > 0.5 ? -0.68 : 0.68) * k)), way = to - from, m = side === 'L' ? 1 : -1;
    const put = (points: [number, number][]) => { const c = curve(points); return (s: number) => from + way * c(s); };
    // A little the wrong way to take a run, slowly over the dead point, then it falls to the stop and springs.
    const lever = put([[0.14, 0], [0.36, -0.06], [0.62, 0.30], [0.86, 1.02], [0.95, 0.97], [1.04, 1], [2.04, 1], [2.22, 1.05], [2.70, 0.22], [2.92, -0.025], [3.10, 0]]);
    // The needle comes after it, swings past, and calms down.
    const needle = put([[0.52, 0], [1.06, 1.10], [1.24, 0.90], [1.40, 1.05], [1.56, 1], [2.34, 1], [2.96, -0.10], [3.14, 0.06], [3.30, -0.02], [3.45, 0]]);
    // The body goes before the hand, the head stays with the needle.
    const body = curve([[0, 0], [0.24, -0.35], [0.76, 1], [1.10, 0.85], [1.90, 0.85], [2.12, 1.0], [2.72, -0.12], [3.20, 0]]), head = curve([[0.10, 0], [0.42, 0.5], [0.95, 1], [2.20, 1], [2.85, 0], [3.40, 0]]);
    const yes = curve([[1.42, 0], [1.54, -0.3], [1.74, 1], [1.96, 0]]), effort = curve([[0.20, 0], [0.42, 1], [0.86, 1], [1.02, 0]]), good = curve([[1.40, 0], [1.60, 1], [2.40, 1], [2.75, 0]]), smile = face('smile');
    return (s) => ({
      ...(prop?.moving.includes('value') ? { options: { [prop.name]: { value: Math.max(0, Math.min(1, lever(s))), needle: Math.max(-0.05, Math.min(1.05, needle(s))) } } } : {}),
      shift: [m * 0.016 * k * body(s), 0, -0.010 * k * body(s)],
      joints: {
        hips: [0, 0, m * 0.8 * k * body(s)], spine: [-1.6 * k * body(s), m * 1.5 * k * body(s), -m * 1.4 * k * body(s)], chest: [-0.6 * k * body(s), m * 2.6 * k * body(s), 0],
        neck: [2.4 * k * yes(s), -m * 1.5 * k * body(s), 0], head: [1.6 * k * head(s) + 4.2 * k * yes(s), -m * 2.2 * k * body(s), m * 2.4 * k * head(s)],
      },
      face: { ...(smile ? { to: smile, share: good(s) } : {}), lids: 1 - 0.20 * effort(s), brows: 0.0035 * good(s) - 0.002 * effort(s) },
    });
  },
});
