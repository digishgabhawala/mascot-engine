import * as THREE from 'three';
import { defineProp, lineScale, surface, z } from '../engine/kit.ts';
import { Chance, inkLine, lathe } from '../shapes/index.ts';
import { TONE, footShadow, solidOf } from './parts/looks.ts';

/** One leaf that rises from the origin and bends over towards +Z: its two halves, and the rib between them. */
function leaf(long: number, wide: number, bend: number, shape: (t: number) => number): { halves: THREE.BufferGeometry[]; rib: { at: THREE.Vector3; normal: THREE.Vector3 }[] } {
  const n = 20, rib: { at: THREE.Vector3; normal: THREE.Vector3 }[] = [], position: number[][] = [[], []], normal: number[] = [], index: number[] = [];
  let y = 0, z = 0;
  for (let i = 0; i <= n; i++) {
    const t = i / n, a = bend * t * t, half = Math.max(0.0015, (wide / 2) * shape(t)), out = [0, Math.sin(a), -Math.cos(a)] as const;
    for (const s of [0, 1] as const) position[s]!.push(0, y, z, (s ? 1 : -1) * half, y + out[1] * half * 0.16, z + out[2] * half * 0.16); // a shallow V
    normal.push(...out, ...out);
    rib.push({ at: new THREE.Vector3(0, y, z), normal: new THREE.Vector3() });
    if (i) { const c = i * 2; index.push(c - 2, c - 1, c, c, c - 1, c + 1); }
    y += (Math.cos(a) * long) / n;
    z += (Math.sin(a) * long) / n;
  }
  const halves = position.map((p) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
    g.setIndex(index);
    // Lines grow thin towards the tip, as a pen would draw it.
    return lineScale(g, (at) => Math.max(0.45, 1 - 0.55 * Math.max(0, at.y / Math.max(y, 0.01))));
  });
  return { halves, rib: rib.slice(1, -2) };
}

/** Broad with a stalk and a point, a sword, and a drop. */
const SHAPE = {
  leafy: (t: number) => (t < 0.24 ? 0.07 : Math.sin(Math.PI * ((t - 0.24) / 0.76) ** 0.72) ** 0.8),
  sword: (t: number) => (0.62 + 0.55 * t) * Math.min(1, (1 - t) * 2.4) ** 0.7,
  small: (t: number) => Math.sin(Math.PI * (0.10 + 0.90 * t) ** 0.95) ** 0.7,
};

/** Potted plant. Its leaves are a dusty blue-green, so they never compete with Dev's shirt. */
export default defineProp({
  id: 'plant',
  options: z.strictObject({
    kind: z.enum(['leafy', 'sword', 'small']).default('leafy'),
    /** Height of the whole plant. Default: 0.95 leafy, 0.8 sword, 0.24 small. */
    height: z.number().min(0.12).max(1.8).optional(),
    pot: z.enum(['terracotta', 'cream', 'blue', 'slate', 'yellow']).default('terracotta'),
  }),
  create({ kind, height, pot }, seed) {
    const tall = height ?? { leafy: 0.95, sword: 0.8, small: 0.24 }[kind];
    const root = new THREE.Group(), chance = new Chance(seed, `plant ${kind}`), clay = solidOf(pot, 'pot', { shadowAt: 0.12, outline: tall > 0.4 ? 0.0125 : 0.0085 });
    const ph = tall * (kind === 'small' ? 0.42 : 0.30), pr = ph * (kind === 'small' ? 0.56 : 0.50);
    root.add(new THREE.Mesh(lathe([[0, 0], [pr * 0.72, 0], [pr * 0.96, ph * 0.80], [pr * 1.08, ph * 0.80], [pr * 1.10, ph], [pr * 0.94, ph], [pr * 0.92, ph * 0.9], [0, ph * 0.9]]), clay));
    root.add(new THREE.Mesh(new THREE.CircleGeometry(pr * 0.93, 40).rotateX(-Math.PI / 2).translate(0, ph * 0.93, 0), solidOf(['#6b4a3a', '#533729'], 'earth', { shadowAt: -1, edge: 0.005 })));
    root.add(footShadow([pr * 1.25, pr * 1.1], [pr * 0.08, pr * 0.05]));
    const n = { leafy: 10, sword: 7, small: 9 }[kind], room = tall - ph * 0.9, line = tall > 0.4 ? 0.0125 : 0.0085;
    for (let i = 0; i < n; i++) {
      // The outer ring leans out, the inner leaves stand up.
      const inner = i >= n - 4, turn = i * 137.5 + chance.between(-14, 14), [light, dark] = [TONE.leaf, ['#5e9f89', '#427a68'], ['#82bfa8', '#5a9883']][i % 3]!;
      const half = (color: string) => surface({ color, region: `leaf ${i}`, edge: line * 0.55, fold: line * 0.55, outline: line, inside: 0.3, shadowAt: -1 });
      const [long, wide, bend, lean] = kind === 'sword' ? [room * (inner ? 1 : chance.between(0.62, 0.84)), room * 0.17, 0.12, inner ? 6 : 17]
        : kind === 'small' ? [room * (inner ? 1 : 0.92), room * 0.46, 0.35, inner ? 14 : 52]
          : [room * (inner ? chance.between(0.88, 1.02) : chance.between(0.74, 0.90)), room * 0.40, inner ? 0.45 : 0.75, inner ? 12 : 38];
      const { halves, rib } = leaf(long, wide, bend, SHAPE[kind]), g = new THREE.Group(), looks = [half(light!), half(dark!)];
      g.add(...halves.map((h, k) => new THREE.Mesh(h, looks[k])), inkLine(rib, { host: looks[0]!, width: line * 0.35, taper: [0.1, 0.5] }));
      g.rotation.set((lean * Math.PI) / 180, (turn * Math.PI) / 180, 0, 'YXZ');
      g.position.set(Math.sin((turn * Math.PI) / 180) * pr * 0.25, ph * 0.88, Math.cos((turn * Math.PI) / 180) * pr * 0.25);
      root.add(g);
    }
    return { root };
  },
});
