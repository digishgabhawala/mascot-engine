import * as THREE from 'three';
import { defineProp, paintShadow, z, type Contact, type Surface } from '../engine/kit.ts';
import { arc } from '../drawings/index.ts';
import { extrude, lathe } from '../shapes/index.ts';
import { decal, dim, group, lit, mesh, pen, put, shapeOf, sickle, type P2 } from './parts/finish.ts';
import { TONE, footShadow, marker, plate, slab, solidOf, type Tone } from './parts/looks.ts';

const RAD = Math.PI / 180, LINE = 0.0115;
/** Arc length of one tooth and one gap on the rolling circle, the same for all wheels of a train, so that they mesh. */
const PITCH = 0.052, TALL = 0.0225;

/** A wheel facing +Z: strong teeth, a raised rim, and round windows between broad spokes. `teeth` decides its size. */
function wheel(teeth: number, thick: number, look: Surface, hub: Surface): THREE.Group {
  const g = new THREE.Group(), r = (teeth * PITCH) / (Math.PI * 2), root = r - TALL * 0.52, tip = r + TALL * 0.48, step = 360 / teeth;
  // Each tooth is broad at its foot and narrower at its head, with a small round at the foot.
  const outline: P2[] = [];
  for (let i = 0; i < teeth; i++) {
    const a = i * step, foot = step * 0.29, head = step * 0.165;
    outline.push(...arc(0, 0, root, a - step / 2, a - foot, 3), ...arc(0, 0, tip, a - head, a + head, 4), ...arc(0, 0, root, a + foot, a + step / 2, 3).slice(0, -1));
  }
  const body = shapeOf(outline), bore = r * 0.30, rim = root - 0.013, wide = r > 0.075, windows: P2[][] = [];
  if (wide) {
    const n = teeth % 5 === 0 || r > 0.115 ? 5 : 4, inner = bore + r * 0.10, outer = rim - r * 0.05, half = 180 / n;
    for (let i = 0; i < n; i++) {
      const a = 90 + (360 / n) * (i + 0.5), wi = half * 0.52, wo = half * 0.72;
      windows.push([...arc(0, 0, outer, a - wo, a + wo, 14), ...arc(0, 0, inner, a + wi, a - wi, 10)]);
    }
  }
  for (const w of windows) body.holes.push(new THREE.Path(w.map(([x, y]) => new THREE.Vector2(x, y))));
  // The flanks are always in shade: that gives the wheel its thickness from every side.
  g.add(mesh(paintShadow(extrude(body, thick, 0.0035), (p, n) => (Math.abs(n.z) < 0.6 && (p.x * n.x + p.y * n.y) / Math.hypot(p.x, p.y) < 0.92 ? 1 : 0)), look));
  // The rim stands out a little from the spokes, front and back; its light lies upper left, its shade lower right.
  for (const side of [1, -1]) {
    const f = put(new THREE.Group(), [0, 0, 0], [0, side > 0 ? 0 : 180, 0]), at = thick / 2 + 0.0002;
    f.add(pen(look, arc(0, 0, rim, 0, 360, 48).map(([x, y]) => [x, y, at] as const), { out: [0, 0, 1], width: 0.0040, closed: true, taper: [0, 0] }));
    for (const edge of [outline, ...windows]) f.add(pen(look, edge.map(([x, y]) => [x, y, at - 0.0008] as const), { out: [0, 0, 1], width: 0.0038, closed: true, straight: true, taper: [0, 0] }));
    g.add(f, put(mesh(lathe([[0, 0], [bore, 0], [bore, 0.006], [bore - 0.004, 0.0095], [bore * 0.50, 0.0095], [bore * 0.44, 0.0095]]).rotateX(Math.PI / 2), hub), [0, 0, side * thick / 2], [0, side > 0 ? 0 : 180, 0]),
      put(mesh(new THREE.CylinderGeometry(bore * 0.44, bore * 0.44, 0.004, 32).rotateX(Math.PI / 2), solidOf('dark', 'axle', { outline: LINE, edge: 0.005 })), [0, 0, side * (thick / 2 + 0.0085)]));
  }
  // The corners of the teeth, seen when the wheel is turned.
  for (let i = 0; i < teeth; i++) for (const s of [-1, 1]) {
    const [x, y] = arc(0, 0, tip, i * step + s * step * 0.165, 0, 1)[0]!;
    g.add(pen(look, [[x, y, -thick / 2 + 0.002], [x, y, thick / 2 - 0.002]], { out: [x, y, 0], width: 0.0040, taper: [0, 0] }));
  }
  g.userData = { r, tip, rim, bore, thick };
  return g;
}
/** Light and shade that stay where the light is while the wheel turns under them. */
function shine({ r, rim, bore, thick }: { r: number; rim: number; bore: number; thick: number }, look: Surface, hub: Surface): THREE.Group {
  const g = new THREE.Group(), at = thick / 2 + 0.0004, band = (rim + r - TALL * 0.52) / 2;
  g.add(decal(sickle(band, 100, 172, 0.0082), lit(look, 0.6, 2), [0, 0, at]), decal(sickle(band, -80, 10, 0.0095), dim(look, 2), [0, 0, at]), decal(sickle(bore * 0.74, 100, 178, bore * 0.16), lit(hub, 0.65, 2), [0, 0, thick / 2 + 0.0098]));
  return g;
}

/** One toothed wheel to hold by its rim, or a small train on a board with a crank. They face +Z. */
export default defineProp({
  id: 'gear',
  options: z.strictObject({
    /** 1 = a loose wheel, standing on its teeth. 2 or 3 = a train on a board. */
    wheels: z.number().int().min(1).max(3).default(1),
    /** Rounds the first wheel has made; the others follow, slower or faster, in turn left and right. */
    turn: z.number().default(0),
    color: z.enum(['yellow', 'coral', 'blue', 'steel', 'terracotta']).default('yellow'),
    /** The loose wheel: how far across, in metres. 0.12 fits between the fingertips. */
    size: z.number().min(0.10).max(0.42).default(0.22),
    wood: z.enum(['birch', 'oak', 'walnut']).default('birch'),
  }),
  moving: ['turn'],
  create({ wheels, turn, color, size, wood }) {
    const root = new THREE.Group(), line = { outline: LINE as number, edge: 0.0055, fold: 0.0055 };
    const thin = wheels === 1 ? Math.min(LINE, Math.max(0.0078, size * 0.055)) : LINE;
    line.outline = thin;
    const own = (tone: Tone, i: number): [Surface, Surface] => [solidOf(tone, `wheel ${i}`, { ...line, shadowAt: 0.3, fold: 'none' }), solidOf(tone === 'steel' ? 'slate' : 'steel', `hub ${i}`, line)];
    if (wheels === 1) {
      const teeth = Math.max(7, Math.min(16, Math.round((size * 0.80 * Math.PI) / PITCH))), [look, hub] = own(color, 0), g = wheel(teeth, 0.036, look, hub), { tip } = g.userData as { tip: number }, k = size / 2 / tip;
      const spin = group(g), stand = put(group(spin, shine(g.userData as never, look, hub), put(shine(g.userData as never, look, hub), [0, 0, 0], [0, 180, 0])), [0, size / 2, 0]);
      stand.scale.setScalar(k);
      // It stands on two teeth.
      const rest = 90 - 180 / teeth;
      stand.position.y = ((g.userData as { tip: number }).tip * Math.cos((180 / teeth) * RAD) + TALL * 0.03) * k;
      root.add(stand, footShadow([size * 0.36, 0.040], [0.006, 0.004]));
      const change = (now: { turn: number }) => { spin.rotation.z = (-now.turn * 360 + 270 - rest - 180) * RAD; };
      change({ turn });
      const flat = tip - TALL * 0.5, contacts: Record<string, Contact> = {
        // Between the fingertips of both hands, by its rim at the sides.
        left: { at: marker(stand, [-flat, 0, 0], [0, -90]) }, right: { at: marker(stand, [flat, 0, 0], [0, 90]) },
        under: { at: marker(stand, [0, -flat, 0], [90, 0]) },
      };
      // In one hand: the fist closes round the lower right of the rim, thumb in front.
      const grip = new THREE.Object3D();
      grip.position.set(flat * 0.64, -flat * 0.64, 0);
      grip.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, -1), new THREE.Vector3(Math.SQRT1_2, Math.SQRT1_2, 0), new THREE.Vector3(Math.SQRT1_2, -Math.SQRT1_2, 0)));
      stand.add(grip);
      return { root, grip, change, contacts };
    }

    // Two or three wheels on pins, on a board that stands on a foot. The crank sits on the first.
    // After a whole round of the first wheel the others look as they did, so a turning train can loop.
    const counts = [14, 8, 10].slice(0, wheels), tones: Tone[] = [color, ...(['blue', 'coral', 'yellow'] as Tone[]).filter((t) => t !== color)], radii = counts.map((n) => (n * PITCH) / (Math.PI * 2)), across = 0.038;
    const centres: P2[] = [[wheels === 2 ? -0.075 : -0.125, 0.225]];
    [18, -26].slice(0, wheels - 1).forEach((a, i) => { const [x, y] = centres[i]!, far = radii[i]! + radii[i + 1]! + 0.0012; centres.push([x + far * Math.cos(a * RAD), y + far * Math.sin(a * RAD)]); });
    const left = centres[0]![0] - radii[0]! - 0.045, right = centres.at(-1)![0] + radii.at(-1)! + 0.045, bw = right - left, mid = (left + right) / 2, plank = solidOf(wood, 'board', line);
    const back = -0.030, bh = 0.355;
    root.add(slab([bw, bh, 0.026], [mid, bh / 2 + 0.030, back], plank, { round: 0.012, lines: false }), slab([bw + 0.030, 0.034, 0.150], [mid, 0.017, back + 0.012], solidOf(wood, 'foot', line), { round: 0.008, lines: false }), footShadow(plate(bw + 0.070, 0.190, 0.03), [mid + 0.005, back + 0.018]));
    // Grain, and a screw in each corner.
    for (const [x0, x1, y, dip] of [[0.10, 0.52, 0.352, 0.006], [0.62, 0.90, 0.330, -0.004], [0.30, 0.66, 0.066, 0.005], [0.72, 0.93, 0.090, 0.003]] as const) root.add(pen(plank, [[left + bw * x0, y, back + 0.0132], [left + bw * (x0 + x1) / 2, y + dip, back + 0.0132], [left + bw * x1, y, back + 0.0132]], { out: [0, 0, 1], width: 0.0036, color: TONE[wood][1] }));
    for (const x of [left + 0.020, right - 0.020]) for (const y of [0.056, bh + 0.008]) root.add(put(mesh(new THREE.CylinderGeometry(0.0078, 0.0078, 0.004, 24).rotateX(Math.PI / 2), solidOf('steel', 'screws', { ...line, edge: 0.0040 })), [x, y, back + 0.014]));
    const spins = centres.map(([x, y], i) => {
      const [look, hub] = own(tones[i]!, i), g = wheel(counts[i]!, across, look, hub), spin = group(g);
      root.add(put(group(spin, shine(g.userData as never, look, hub)), [x, y, 0.010]), put(mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.03, 20).rotateX(Math.PI / 2), solidOf('dark', 'pins', line)), [x, y, -0.016]));
      return spin;
    });
    // Crank: an arm from the hub, and a wooden handle that stays level in the hand.
    const crank = new THREE.Group(), steel = solidOf('slate', 'crank', { ...line, casts: true }), knob = solidOf('red', 'handle', line), swing = 0.082, out = across / 2 + 0.022;
    crank.add(put(mesh(extrude(shapeOf([...arc(0, 0, 0.0205, 180, 360, 14), ...arc(0, swing, 0.0155, 0, 180, 14)]), 0.013, 0.003), steel), [0, 0, out]), put(mesh(lathe([[0, 0], [0.0125, 0], [0.0125, 0.006], [0.0175, 0.012], [0.0205, 0.040], [0.0190, 0.078], [0.0140, 0.090], [0, 0.092]]).rotateX(Math.PI / 2), knob), [0, swing, out + 0.005]));
    crank.add(put(mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.005, 6).rotateX(Math.PI / 2), solidOf('steel', 'nut', { ...line, edge: 0.0042 })), [0, 0, out + 0.008]));
    root.add(put(crank, [centres[0]![0], centres[0]![1], 0.010]));
    const change = (now: { turn: number }) => {
      let a = -now.turn * 360, last = 90;
      spins.forEach((s, i) => {
        if (i) {
          // The way to this wheel, seen from the one before: a tooth there meets a gap here.
          const [x0, y0] = centres[i - 1]!, [x1, y1] = centres[i]!, way = Math.atan2(y1 - y0, x1 - x0) / RAD, k = counts[i - 1]! / counts[i]!;
          a = way + 180 + 180 / counts[i]! - (a - way) * k;
        }
        s.rotation.z = a * RAD;
        last = a;
      });
      crank.rotation.z = (-now.turn * 360 - 38) * RAD;
      return last;
    };
    change({ turn });
    const handle = marker(crank, [0, swing, out + 0.052]);
    return { root, change, contacts: { crank: { at: handle }, board: { at: marker(root, [left, 0.24, back], [0, -90]), area: [0, 0.08] } } };
  },
});
