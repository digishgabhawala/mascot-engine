import * as THREE from 'three';
import { z } from '../../engine/kit.ts';
import { clamp01 } from '../finish.ts';
import { behaviour } from './behaviour.ts';

/** Shows the first share of these pen lines. Gives back the end of the last one, always the same point. */
export function reveal(strokes: readonly THREE.LineSegments[]): (share: number) => THREE.Vector3 {
  const counts = strokes.map((s) => s.geometry.getAttribute('position').count / 2), all = counts.reduce((a, b) => a + b, 0), at = new THREE.Vector3(), next = new THREE.Vector3();
  return (share) => {
    const done = clamp01(share) * all;
    let before = 0;
    strokes.forEach((s, i) => {
      const mine = Math.max(0, Math.min(counts[i]!, done - before)), p = s.geometry.getAttribute('position'), whole = Math.floor(mine);
      s.geometry.setDrawRange(0, whole * 2);
      s.visible = whole > 0;
      if (mine > 0 || i === 0) { const k = Math.min(whole, counts[i]! - 1); at.fromBufferAttribute(p, k * 2).lerp(next.fromBufferAttribute(p, k * 2 + 1), Math.min(1, mine - k)); }
      before += counts[i]!;
    });
    return at;
  };
}

export default behaviour({
  says: 'Pen lines that draw themselves one after another, with a pen at the end of the line.',
  settings: z.strictObject({
    /** Name of an earlier group that holds the lines, and of the pen: a group beside it with its tip at its own origin. */
    lines: z.string(), pen: z.string().optional(),
    /** 0 = nothing, 1 = all. */
    done: z.number(),
  }),
  groups: ['lines'],
  create({ lines, pen, done }, { part }) {
    const strokes = part(lines)!.children.filter((c): c is THREE.LineSegments => c instanceof THREE.LineSegments);
    if (!strokes.length) throw new Error(`the group "${lines}" holds no pen lines; use a group with parts of the kind "pen"`);
    const show = reveal(strokes), tip = pen ? part(pen) : undefined, rest = tip?.position.clone();
    const change = (now: { done: number }): void => { const at = show(now.done); if (tip) tip.position.copy(rest!).add(at); };
    change({ done });
    return { change };
  },
});
