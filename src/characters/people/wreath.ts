import type * as THREE from 'three';
import { ease, gridMesh, onSection, through, type Sections } from './form.ts';
import type { Points } from './sheet.ts';

/**
 * Hair round a bald head: a shell between two drawn edges, over the ears and round the back. It comes out of
 * the skin along both, so the crown runs on into it, and where the edges meet at the temples it lies under the skin.
 */
export function wreath(cap: Sections, low: (degrees: number) => number, bald: Points): THREE.BufferGeometry {
  const turns: number[] = [], rows = 24, UNDER = 0.016, top = through(bald);
  for (let d = -180; d < 180; d += 1.5) turns.push(d);
  return gridMesh(rows, turns.length, (i, j) => {
    const d = turns[j]!, from = low(d), to = top(Math.abs(d)), high = Math.max(0, to - from), there = ease(high, 0.004, 0.022);
    // Closer together at both edges, where the shell bends down to the skin.
    const k = i / (rows - 1), s = k * k * (3 - 2 * k), y = from + high * s, reach = Math.min(0.012, high * 0.4);
    const full = there * Math.min(ease(y - from, -0.0015, reach * 0.45), ease(to - y, 0, reach));
    const p = onSection(cap, y, d), middle = p.clone().set(0, y, 0.01);
    return p.addScaledVector(middle.sub(p).normalize(), UNDER * (1 - full));
  }, { loop: true });
}
