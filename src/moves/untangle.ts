import { curve, defineMove } from '../engine/kit.ts';

export default defineMove({
  id: 'untangle', says: 'pulls at what both hands hold, harder each time, until it gives; for a mess, dependencies, integrations', times: 3, whole: true,
  length: () => 4,
  create({ seconds, times, strength: k, prop, face, chance }) {
    // Together, apart with a jerk, hold with effort, let go. The last pull is the strongest, and the longest.
    const long = Array.from({ length: times }, (_, i) => 1 + (i === times - 1 ? 0.45 : 0)), sum = long.reduce((a, b) => a + b, 0), points: [number, number][] = [[0, 0]], hard: [number, number][] = [[0, 0]];
    let from = 0;
    long.forEach((l, i) => {
      const d = (seconds * l) / sum, much = times === 1 ? 1 : 0.55 + (0.45 * i) / (times - 1), at = (u: number) => from + d * u;
      points.push([at(0.20), -0.24 * much], [at(0.36), 1.10 * much], [at(0.44), 0.93 * much], [at(0.68), 1.02 * much], [at(0.90), -0.05 * much], [at(1), 0]);
      hard.push([at(0.22), 0], [at(0.36), much], [at(0.68), much], [at(0.88), 0], [at(1), 0]);
      from += d;
    });
    const pull = curve(points), strain = curve(hard), turn = chance.next() * 6;
    const late = (s: number, delay: number) => pull(s - delay < 0 ? s - delay + seconds : s - delay);
    const glad = face('bigSmile', 'grin'), tight = face('strained', 'frustrated'), last = seconds - (seconds * long.at(-1)!) / sum;
    const win = curve([[last + (seconds - last) * 0.34, 0], [last + (seconds - last) * 0.46, 1], [seconds - 0.12, 1], [seconds, 1]]), start = curve([[0, 1], [seconds * 0.10, 1], [seconds * 0.17, 0]]);
    return (s) => {
      const p = pull(s) * k, q = late(s, 0.05) * k, b = late(s, 0.09) * k, h = late(s, 0.15) * k, shake = 0.0016 * strain(s) * Math.sin(s * 2 * Math.PI * Math.round(9 * seconds) / seconds + turn);
      const cheerful = Math.max(win(s), start(s));
      return {
        // One hand pulls up and out along an arc, the other holds against it and gives way a little later.
        limbs: {
          handR: { hold: 1, by: [-0.052 * p, 0.075 * p + shake, -0.020 * p * p], turn: [-10 * p, 0, 9 * p] },
          handL: { hold: 1, by: [0.046 * q, 0.022 * q - shake, 0.012 * q], turn: [4 * q, 0, -9 * q] },
        },
        joints: { spine: [-2.8 * b, 0, 0], chest: [-1.6 * b, -3.4 * b, 1.4 * b], neck: [1.2 * h, 0, 0], head: [2.2 * h, 1.5 * h, -3.2 * h] },
        shift: [0, 0, -0.010 * b],
        face: { ...(tight && cheerful < 0.5 ? { to: tight, share: 0.75 * strain(s) * (1 - cheerful) } : glad ? { to: glad, share: cheerful } : {}), brows: 0.002 * cheerful, lids: 1 - 0.18 * strain(s) },
        ...(prop?.moving.includes('pull') ? { options: { [prop.name]: { pull: Math.max(-0.2, Math.min(1.2, late(s, 0.06) * k)) } } } : {}),
      };
    };
  },
});
