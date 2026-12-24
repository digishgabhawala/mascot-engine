import { curve, defineMove, wrap, type Side } from '../engine/kit.ts';

interface Stroke { at: number; x: number; y: number }

export default defineMove({
  id: 'typing', says: 'types with both hands, in bursts with short pauses; for everyday building and writing', times: 1, whole: true, needs: 'touch',
  length: () => 4,
  create({ seconds, strength: k, chance }) {
    // One row of strokes for both hands, mostly in turn, about seven a second, with a pause to think.
    const strokes: Record<Side, Stroke[]> = { L: [], R: [] }, pauses = Math.max(1, Math.round(seconds / 2)), part = seconds / pauses;
    let side: Side = 'L';
    for (let p = 0; p < pauses; p++) {
      const from = p * part + 0.10, to = (p + 1) * part - chance.between(0.42, 0.62);
      for (let at = from; at < to; at += chance.between(0.115, 0.175)) {
        if (chance.next() < 0.88) side = side === 'L' ? 'R' : 'L';
        const row = strokes[side], last = row.at(-1);
        // A hand needs time to come up again.
        if (!last || at - last.at > 0.2) row.push({ at, x: chance.between(-0.016, 0.016), y: chance.between(-0.007, 0.009) });
      }
    }
    /** Where a hand is: still on the keys at a stroke, and only moving on while it is up. */
    const handAt = (row: readonly Stroke[], s: number) => {
      const next = row.findIndex((q) => q.at > s), b = row[next < 0 ? 0 : next]!, a = row.at((next < 0 ? row.length : next) - 1)!;
      const gap = wrap(b.at - a.at, seconds) || seconds, since = wrap(s - a.at, seconds), rest = 0.05, go = Math.min(gap - rest, 0.24);
      const u = Math.max(0, Math.min(1, (since - (gap - go)) / go)), move = u * u * (3 - 2 * u);
      // Up slowly, down fast.
      return { x: a.x + (b.x - a.x) * move, y: a.y + (b.y - a.y) * move, up: Math.min(1, go / 0.2) * Math.sin(Math.PI * u ** 1.35) ** 1.2, press: since < 0.07 || gap - since < 0.02 };
    };
    // The eyes run along a line and jump back; now and then they check the keys.
    const lines = Math.max(1, Math.round(seconds / 2)), read = curve([[0, 0], [0.72, 1], [0.80, 1], [0.92, 0], [1, 0]]), glance = curve([[0.60, 0], [0.64, 1], [0.76, 1], [0.80, 0]]);
    const nod = curve([[0, 0], [0.30, 1], [0.70, 0.2], [0.85, 0.7], [1, 0]]);
    return (s) => {
      const l = handAt(strokes.L, s), r = handAt(strokes.R, s), line = wrap((s * lines) / seconds, 1), think = wrap(s / seconds + 0.35, 1);
      const put = (h: typeof l, m: 1 | -1) => ({ by: [h.x * k, h.y * k, 0.026 * k * h.up] as [number, number, number], turn: [15 * k * h.up, 0, m * 60 * h.x * k] as [number, number, number] });
      return {
        limbs: { handL: put(l, 1), handR: put(r, -1) },
        // The fingers go down with the hand and stretch again as it comes up.
        hands: { L: l.press ? 'relaxed' : 'open', R: r.press ? 'relaxed' : 'open' },
        joints: {
          chest: [0.5 * k * (l.up + r.up), 1.0 * k * (r.up - l.up), 0], neck: [1.0 * k * nod(think), 0, 0],
          head: [2.0 * k * nod(think) + 2.5 * k * glance(line), 2.2 * k * (read(line) - 0.5), 1.4 * k * (nod(think) - 0.45)],
        },
        face: { gaze: [0.0030 * k * (read(line) - 0.5), -0.0018 * k * glance(line)] },
      };
    };
  },
});
