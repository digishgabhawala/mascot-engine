import { curve, defineMove } from '../engine/kit.ts';

export default defineMove({
  id: 'nod', says: 'nods, the first nod deeper than the next; for yes, agreed, that works', times: 2,
  length: (times) => 0.55 + 0.42 * times,
  create({ times, strength: k }) {
    // Up a little first, then down; every further nod is smaller.
    const points: [number, number][] = [[0, 0], [0.16, -0.28]];
    for (let i = 0; i < times; i++) { const at = 0.16 + 0.42 * i, much = 0.58 ** i; points.push([at + 0.20, much], [at + 0.42, i < times - 1 ? -0.10 * much : -0.06]); }
    points.push([0.55 + 0.42 * times, 0]);
    const way = curve(points), last = 0.55 + 0.42 * times;
    // The neck leads, the head follows, the chest hardly moves. All come to rest at the end.
    const late = (delay: number) => (s: number) => way(Math.max(0, s - delay * Math.min(1, Math.max(0, (last - s) / 0.3))));
    const head = late(0.045), chest = late(0.10);
    return (s) => ({
      joints: { neck: [4.5 * k * way(s), 0, 0], head: [8.5 * k * head(s), 0, 0], chest: [1.4 * k * chest(s), 0, 0] },
      // The eyes stay on what they look at.
      face: { gaze: [0, 0.0030 * k * head(s)], lids: 1 - 0.16 * Math.max(0, head(s)) * k, brows: -0.0015 * k * head(s) },
    });
  },
});
