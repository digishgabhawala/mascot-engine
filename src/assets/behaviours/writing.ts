import * as THREE from 'three';
import { z } from '../../engine/kit.ts';
import { clamp01 } from '../finish.ts';
import { behaviour } from './behaviour.ts';

export default behaviour({
  says: 'Pen lines that draw themselves one after another, with a pen at the end of the line.',
  settings: z.strictObject({
    /** Name of an earlier group that holds the lines, and of the pen: a group beside it with its tip at its own origin. */
    lines: z.string(), pen: z.string().optional(),
    /** 0 = nothing, 1 = all. */
    done: z.number(),
  }),
  create({ lines, pen, done }, { part }) {
    const strokes = part(lines)!.children as THREE.LineSegments[], tip = pen ? part(pen) : undefined, rest = tip?.position.clone();
    const counts = strokes.map((s) => s.geometry.getAttribute('position').count / 2), all = counts.reduce((a, b) => a + b, 0), at = new THREE.Vector3(), next = new THREE.Vector3();
    const change = (now: { done: number }): void => {
      const done = clamp01(now.done) * all;
      let before = 0;
      strokes.forEach((s, i) => {
        const mine = Math.max(0, Math.min(counts[i]!, done - before)), p = s.geometry.getAttribute('position'), whole = Math.floor(mine);
        s.geometry.setDrawRange(0, whole * 2);
        s.visible = whole > 0;
        if (mine > 0 || i === 0) { const k = Math.min(whole, counts[i]! - 1); at.fromBufferAttribute(p, k * 2).lerp(next.fromBufferAttribute(p, k * 2 + 1), Math.min(1, mine - k)); }
        before += counts[i]!;
      });
      if (tip) tip.position.copy(rest!).add(at);
    };
    change({ done });
    return { change };
  },
});
