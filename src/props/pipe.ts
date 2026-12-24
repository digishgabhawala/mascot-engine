import * as THREE from 'three';
import { defineProp, z } from '../engine/kit.ts';
import { arc } from '../drawings/index.ts';
import { extrude, lathe, tube } from '../shapes/index.ts';
import { band, clamp01, decal, flow, group, lit, mesh, put, shapeOf, soft, stitches, swash, type P2, type P3 } from './parts/finish.ts';
import { footShadow, marker, plate, solidOf } from './parts/looks.ts';

/** A pipe that comes out of the ground, bends, runs level at the height of his chest, and goes down again. It leaks from a crack in the level part; a patch stops it. It faces +Z. */
export default defineProp({
  id: 'pipe',
  options: z.strictObject({
    /** Water from the crack: 0 = dry, 1 = a strong jet. A patch that is on stops it. */
    leak: z.number().min(0).max(1).default(1),
    /** The patch: 0 = not there, in between = on its way to the pipe, 1 = wrapped on. */
    patch: z.number().min(0).max(1).default(0),
    /** Rounds the water has run; let it grow to make the drops move. */
    flow: z.number().default(0),
    /** Rounds of the hand wheel. */
    valve: z.number().default(0),
    color: z.enum(['yellow', 'steel', 'coral', 'blue']).default('yellow'),
    /** Height of the middle of the level part. */
    height: z.number().min(0.6).max(1.2).default(0.92),
  }),
  moving: ['leak', 'patch', 'flow', 'valve'],
  create({ color, height, ...first }) {
    const root = new THREE.Group(), line = { outline: 0.0140, edge: 0.0068, fold: 0.0068 }, R = 0.062, half = 0.46, bend = 0.13, top = height;
    const metal = solidOf(color, 'pipe', { ...line, shadowAt: 0.30 }), collar = solidOf(color === 'steel' ? 'slate' : 'steel', 'flange', { ...line, shadowAt: 0.25 }), bolts = solidOf('slate', 'bolts', { ...line, outline: 0.0085, edge: 0.0050 });

    // One run of pipe with two round bends.
    const run: P3[] = [[-half, R + 0.006, 0], [-half, top - bend, 0], ...arc(-half + bend, top - bend, bend, 180, 90, 10).map(([x, y]): P3 => [x, y, 0]), ...arc(half - bend, top - bend, bend, 90, 0, 10).map(([x, y]): P3 => [x, y, 0]), [half, R + 0.006, 0]];
    const path = new THREE.CurvePath<THREE.Vector3>();
    run.slice(1).forEach((b, i) => path.add(new THREE.LineCurve3(new THREE.Vector3(...run[i]!), new THREE.Vector3(...b))));
    root.add(mesh(tube(path, R, { segments: 160, sides: 40 }), metal));

    // Flanges where the parts are screwed together: two rings, with bolts between.
    const flange = (at: P3, turn: number): void => {
      const g = put(new THREE.Group(), at, [0, 0, turn]);
      for (const s of [-1, 1]) g.add(put(mesh(lathe([[0, -0.012], ...flow([[R + 0.026, -0.012], [R + 0.030, -0.008], [R + 0.030, 0.008], [R + 0.026, 0.012]], 12), [0, 0.012]]), collar), [0, s * 0.0135, 0]));
      for (let i = 0; i < 6; i++) { const a = ((i + 0.5) / 6) * Math.PI * 2; g.add(put(mesh(new THREE.CylinderGeometry(0.0095, 0.0095, 0.074, 6), bolts), [Math.cos(a) * (R + 0.015), 0, Math.sin(a) * (R + 0.015)])); }
      root.add(g);
    };
    flange([-half, top - bend - 0.030, 0], 0);
    flange([half, top - bend - 0.030, 0], 0);
    flange([-half + bend + 0.030, top, 0], 90);
    flange([half - bend - 0.030, top, 0], 90);
    // Where it goes into the ground.
    for (const x of [-half, half]) root.add(put(mesh(lathe([[0, 0.003], [R + 0.048, 0.003], [R + 0.048, 0.016], [R + 0.018, 0.030], [R + 0.010, 0.046], [0, 0.046]]), collar), [x, 0, 0]), footShadow([0.135, 0.115], [x + 0.012, 0.008]));

    // Light along the upper side of the level part and down the left of the upright ones. The shade is left to the engine.
    const streak = (from: P3, to: P3, out: P3, width: number): void => {
      const n = new THREE.Vector3(...out).normalize(), at = Array.from({ length: 25 }, (_, i) => new THREE.Vector3(...from).lerp(new THREE.Vector3(...to), i / 24).addScaledVector(n, R + 0.0003));
      root.add(band(at, at.map(() => n), (t) => width * Math.sin(Math.PI * t) ** 0.6, lit(metal, 0.55)));
    };
    streak([-0.24, top, 0], [0.04, top, 0], [0, 0.46, 0.89], 0.016);
    streak([0.075, top, 0], [0.125, top, 0], [0, 0.46, 0.89], 0.013);
    for (const x of [-half, half]) streak([x, top - bend - 0.095, 0], [x, top - bend - 0.095 - top * (x < 0 ? 0.40 : 0.16), 0], [-0.50, 0, 0.87], 0.015);

    // Hand wheel on the upright part on the right.
    const vy = top * 0.46, wheel = put(new THREE.Group(), [half, vy, R + 0.075]), red = solidOf('red', 'wheel', { ...line, outline: 0.0115 }), wr = 0.092;
    root.add(put(mesh(lathe([[0, 0], [0.030, 0], [0.030, 0.030], [0.013, 0.038], [0.013, 0.080], [0, 0.080]]).rotateX(Math.PI / 2), collar), [half, vy, R - 0.008]));
    wheel.add(mesh(tube(arc(0, 0, wr, 0, 345, 24).map(([x, y]): P3 => [x, y, 0]), 0.0135, { closed: true }), red));
    for (let i = 0; i < 4; i++) wheel.add(put(mesh(tube([[0, 0, -0.004], [0, wr * 0.5, -0.004], [0, wr, 0]], 0.0095), red), [0, 0, 0], [0, 0, i * 90 + 20]));
    wheel.add(put(mesh(lathe([[0, 0], [0.024, 0], [0.022, 0.016], [0, 0.020]]).rotateX(Math.PI / 2), collar), [0, 0, -0.002]));
    root.add(wheel);

    // The crack: a dark, jagged slit on the front of the level part.
    const cx = -0.02, slit: P2[] = [[-0.088, 0.016], [-0.056, 0.004], [-0.030, 0.019], [0.004, 0.000], [0.036, 0.014], [0.092, -0.008], [0.046, -0.006], [0.014, -0.021], [-0.022, -0.001], [-0.052, -0.014]];
    root.add(decal(shapeOf(slit), solidOf(['#22304a', '#22304a'], 'crack', { shadowAt: -1, edge: 0.004 }), [cx, top, R + 0.0012]));

    // Water sprays out to both sides in jets that run out to a point, drops fly on from there, and one stream falls into a puddle.
    const water = solidOf(['#8fd0f2', '#5da9da'], 'water', { outline: 0.0092, edge: 0.0055, fold: 'none', shadowAt: 0.05, inside: 0.25 });
    /** [sideways, up, forward] speed, share of the fall that is drawn as a jet, thickness. */
    const jets: [number, number, number, number, number][] = [[-0.50, 0.66, 0.30, 0.44, 0.032], [0.54, 0.54, 0.30, 0.42, 0.032], [-0.24, 1.00, 0.22, 0.46, 0.024], [0.27, 0.88, 0.24, 0.44, 0.023]];
    const fly = ([vx, vy, vz]: readonly number[], t: number): THREE.Vector3 => new THREE.Vector3(cx + Math.sign(vx!) * 0.02 + vx! * t, top + vy! * t - 2.4 * t * t, R - 0.01 + vz! * t);
    /** When a drop thrown like this reaches the ground. */
    const lands = (vy: number): number => (vy + Math.sqrt(vy * vy + 9.6 * top)) / 4.8;
    const spray = group(...jets.map((j) => mesh(tube(Array.from({ length: 14 }, (_, i): P3 => fly(j, (i / 13) * j[3]).toArray() as P3), (t) => Math.max(0.0045, j[4] * (1 - t) ** 0.55 * (0.5 + 0.5 * Math.min(1, t * 4))), { sides: 20 }), water)));
    const down = 0.075, stream = mesh(tube(Array.from({ length: 16 }, (_, i): P3 => { const t = i / 15; return [cx + 0.012 * Math.sin(t * 5), top - 0.012 - (top - 0.04) * t ** 1.6, R - 0.004 + down * Math.sqrt(t)]; }), (t) => 0.0150 + 0.008 * Math.sin(t * 9) * (1 - t) + 0.012 * t ** 3, { sides: 20 }), water);
    const drops = Array.from({ length: 12 }, () => { const d = mesh(lathe(flow([[0, -0.018], [0.014, -0.012], [0.017, 0], [0.009, 0.015], [0, 0.034]], 24)), water); root.add(d); return d; });
    // The puddle: an uneven spot, a light on it, and rings where the stream comes down.
    const spot = (k: number) => new THREE.ShapeGeometry(shapeOf(Array.from({ length: 80 }, (_, i): P2 => { const a = (i / 80) * Math.PI * 2, q = k * (1 + 0.10 * Math.sin(2 * a + 0.6) + 0.07 * Math.sin(3 * a + 2)); return [q * Math.cos(a), q * Math.sin(a)]; })), 1).rotateX(-Math.PI / 2);
    const puddle = put(group(mesh(spot(1), solidOf(['#8fd0f2', '#5da9da'], 'puddle', { outline: 0.0110, edge: 0.0055, shadowAt: -1 }))), [cx, 0.002, R + down]);
    const wet = (puddle.children[0] as THREE.Mesh).material as typeof water;
    puddle.add(put(mesh(new THREE.ShapeGeometry(swash([[-0.62, 0.30], [-0.30, 0.52], [0.10, 0.58]], 0.16), 1).rotateX(-Math.PI / 2), lit(wet, 0.7)), [0, 0.001, 0]));
    root.add(spray, stream, puddle);

    // The patch: a cuff of cloth round the pipe, with a seam and two clamps.
    const cloth = solidOf('cream', 'patch', { ...line, outline: 0.0115, shadowAt: 0.30 }), cuff = new THREE.Group(), pw = 0.20;
    cuff.add(put(mesh(lathe([[0, -pw / 2], ...flow([[R + 0.006, -pw / 2], [R + 0.012, -pw / 2 + 0.010], [R + 0.013, 0], [R + 0.012, pw / 2 - 0.010], [R + 0.006, pw / 2]], 24), [0, pw / 2]]), cloth), [0, 0, 0], [0, 0, 90]));
    for (const s of [-1, 1]) {
      cuff.add(put(mesh(lathe([[0, -0.010], [R + 0.018, -0.010], [R + 0.018, 0.010], [0, 0.010]]), bolts), [s * 0.066, 0, 0], [0, 0, 90]), put(mesh(extrude(plate(0.028, 0.024, 0.004), 0.018, 0.003), bolts), [s * 0.066, 0.020, R + 0.016]));
    }
    cuff.add(stitches(cloth, [[-0.044, -0.012, R + 0.0125], [0.044, -0.012, R + 0.0125]], { out: [0, 0, 1] }));
    root.add(cuff);

    const change = (now: { leak: number; patch: number; flow: number; valve: number }): void => {
      const on = soft(now.patch), wet = now.leak * (1 - clamp01((now.patch - 0.55) / 0.35)), run = wet > 0.02;
      cuff.visible = now.patch > 0.001;
      cuff.position.set(cx, top, 0.30 * (1 - on));
      cuff.scale.setScalar(0.85 + 0.15 * on);
      // Less water: shorter jets, of which the thin ones stop first. They tremble a little as the water runs.
      spray.children.forEach((jet, i) => {
        const k = clamp01((wet - (i > 1 ? 0.45 : 0.10)) / 0.55) * (1 + 0.05 * Math.sin((now.flow * 3 + i * 0.37) * Math.PI * 2));
        jet.visible = k > 0.05;
        jet.position.set(cx * (1 - k), top * (1 - k), R * (1 - k));
        jet.scale.setScalar(Math.max(0.01, k));
      });
      stream.visible = run;
      puddle.visible = now.leak > 0.02;
      puddle.scale.set(0.12 + 0.17 * now.leak, 1, 0.08 + 0.09 * now.leak);
      drops.forEach((d, i) => {
        // Each drop belongs to one jet, starts where that jet ends, and falls to the ground.
        const j = jets[i % jets.length]!, from = j[3] * 0.98, to = lands(j[1]), t = (((now.flow + Math.floor(i / 4) / 3 + (i % 4) * 0.19 + 0.08) % 1) + 1) % 1;
        d.visible = wet > (i % 4 > 1 ? 0.5 : 0.2);
        d.position.copy(fly(j, from + (to - from) * t));
        d.position.y += 0.02;
        d.scale.setScalar(0.95 - 0.13 * ((i * 5) % 4));
      });
      wheel.rotation.z = -now.valve * Math.PI * 2;
    };
    change(first);
    return {
      root, change,
      contacts: {
        patch: { at: marker(root, [cx, top, R + 0.013]), area: [0.06, 0.02] }, top: { at: marker(root, [cx, top + R, 0], [-90, 0]), area: [0.16, 0.02] },
        under: { at: marker(root, [cx, top - R, 0], [90, 0]), area: [0.16, 0.02] }, valve: { at: marker(wheel, [-wr, 0, 0.0135]) }, side: { at: marker(root, [half + R, top * 0.62, 0], [0, 90]), area: [0.02, 0.12] },
      },
    };
  },
});
