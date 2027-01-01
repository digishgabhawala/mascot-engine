import * as THREE from 'three';
import { paintShadow, z } from '../../engine/kit.ts';
import { arc } from '../../drawings/index.ts';
import { extrude, lathe } from '../../shapes/index.ts';
import { decal, dim, group, lit, mesh, pen, put, shapeOf, sickle, type P2 } from '../finish.ts';
import { solidOf } from '../looks.ts';
import { behaviour } from './behaviour.ts';

/** Arc length of one tooth and one gap on the rolling circle, the same for all wheels, so that they mesh. */
const PITCH = 0.052, TALL = 0.0225;

export default behaviour({
  says: 'A toothed wheel facing +Z that turns under a light that stays. Two of them mesh when their middles are (teeth + teeth) * 0.008276 + 0.0012 apart. With its teeth it reaches teeth * 0.008276 + 0.0108 from the middle.',
  settings: z.strictObject({
    teeth: z.int().min(6).max(40), thick: z.number().positive(), look: z.string(), hub: z.string(),
    /** Degrees against the clock. At 0 a tooth points to the right. */
    turn: z.number().default(0),
    /** Light on the back too, for a wheel that is seen from both sides. */
    both: z.boolean().default(false),
  }),
  looks: ['look', 'hub'],
  create({ teeth, thick, look: lookName, hub: hubName, turn, both }, { look: lookOf }) {
    const look = lookOf(lookName), hub = lookOf(hubName), g = new THREE.Group(), r = (teeth * PITCH) / (Math.PI * 2), root = r - TALL * 0.52, tip = r + TALL * 0.48, step = 360 / teeth;
    // Each tooth is broad at its foot and narrower at its head, with a small round at the foot.
    const outline: P2[] = [];
    for (let i = 0; i < teeth; i++) {
      const a = i * step, foot = step * 0.29, head = step * 0.165;
      outline.push(...arc(0, 0, root, a - step / 2, a - foot, 3), ...arc(0, 0, tip, a - head, a + head, 4), ...arc(0, 0, root, a + foot, a + step / 2, 3).slice(0, -1));
    }
    const body = shapeOf(outline), bore = r * 0.30, rim = root - 0.013, windows: P2[][] = [];
    // Round windows between broad spokes, if there is room.
    if (r > 0.075) {
      const n = teeth % 5 === 0 || r > 0.115 ? 5 : 4, inner = bore + r * 0.10, outer = rim - r * 0.05, half = 180 / n;
      for (let i = 0; i < n; i++) {
        const a = 90 + (360 / n) * (i + 0.5), wi = half * 0.52, wo = half * 0.72;
        windows.push([...arc(0, 0, outer, a - wo, a + wo, 14), ...arc(0, 0, inner, a + wi, a - wi, 10)]);
      }
    }
    for (const w of windows) body.holes.push(new THREE.Path(w.map(([x, y]) => new THREE.Vector2(x, y))));
    // The flanks are always in shade: that gives the wheel its thickness from every side.
    g.add(mesh(paintShadow(extrude(body, thick, 0.0035), (p, n) => (Math.abs(n.z) < 0.6 && (p.x * n.x + p.y * n.y) / Math.hypot(p.x, p.y) < 0.92 ? 1 : 0)), look));
    // The rim stands out a little from the spokes, front and back.
    for (const side of [1, -1]) {
      const f = put(new THREE.Group(), [0, 0, 0], [0, side > 0 ? 0 : 180, 0]), at = thick / 2 + 0.0002;
      f.add(pen(look, arc(0, 0, rim, 0, 360, 48).map(([x, y]) => [x, y, at] as const), { out: [0, 0, 1], width: 0.0040, closed: true, taper: [0, 0] }));
      for (const edge of [outline, ...windows]) f.add(pen(look, edge.map(([x, y]) => [x, y, at - 0.0008] as const), { out: [0, 0, 1], width: 0.0038, closed: true, straight: true, taper: [0, 0] }));
      g.add(f, put(mesh(lathe([[0, 0], [bore, 0], [bore, 0.006], [bore - 0.004, 0.0095], [bore * 0.50, 0.0095], [bore * 0.44, 0.0095]]).rotateX(Math.PI / 2), hub), [0, 0, side * thick / 2], [0, side > 0 ? 0 : 180, 0]),
        put(mesh(new THREE.CylinderGeometry(bore * 0.44, bore * 0.44, 0.004, 32).rotateX(Math.PI / 2), solidOf('dark', 'axle', { outline: 0.0115, edge: 0.005 })), [0, 0, side * (thick / 2 + 0.0085)]));
    }
    // The corners of the teeth, seen when the wheel is turned.
    for (let i = 0; i < teeth; i++) for (const s of [-1, 1]) {
      const [x, y] = arc(0, 0, tip, i * step + s * step * 0.165, 0, 1)[0]!;
      g.add(pen(look, [[x, y, -thick / 2 + 0.002], [x, y, thick / 2 - 0.002]], { out: [x, y, 0], width: 0.0040, taper: [0, 0] }));
    }
    /** Its light lies upper left, its shade lower right. Both stay where the light is while the wheel turns under them. */
    const shine = (): THREE.Group => {
      const at = thick / 2 + 0.0004, band = (rim + root) / 2;
      return group(decal(sickle(band, 100, 172, 0.0082), lit(look, 0.6, 2), [0, 0, at]), decal(sickle(band, -80, 10, 0.0095), dim(look, 2), [0, 0, at]), decal(sickle(bore * 0.74, 100, 178, bore * 0.16), lit(hub, 0.65, 2), [0, 0, thick / 2 + 0.0098]));
    };
    const spin = group(g), change = (now: { turn: number }): void => { spin.rotation.z = (now.turn * Math.PI) / 180; };
    change({ turn });
    return { root: group(spin, shine(), ...(both ? [put(shine(), [0, 0, 0], [0, 180, 0])] : [])), change };
  },
});
