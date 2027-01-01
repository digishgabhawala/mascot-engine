import * as THREE from 'three';
import { defineProp, z } from '../engine/kit.ts';
import { arc } from '../drawings/index.ts';
import { SurfaceProjector, block, extrude, lathe, solid, type Field } from '../shapes/index.ts';
import { band, dim, group, lit, mesh, pen, put, shapeOf, sickle, swash, tint, type P2, type P3 } from '../assets/finish.ts';
import { TONE, footShadow, marker, mix, plate, solidOf } from '../assets/looks.ts';

/** Deep armchair facing +Z, with rolled arms, a buttoned back and wooden feet. He sits in it by its contact `seat`. */
export default defineProp({
  id: 'armchair',
  options: z.strictObject({
    color: z.enum(['blue', 'coral', 'yellow', 'slate', 'terracotta', 'red']).default('blue'),
    /** A striped blanket over the arm on his left. */
    blanket: z.boolean().default(true),
    wood: z.enum(['oak', 'walnut', 'birch']).default('walnut'),
  }),
  create({ color, blanket, wood }) {
    const root = new THREE.Group(), line = { outline: 0.0150, edge: 0.0075, fold: 0.0075 }, SEAT = 0.31;
    const cloth = solidOf(color, 'frame', { ...line, shadowAt: 0.3 }), arms = solidOf(color, 'arms', { ...line, shadowAt: 0.3, casts: true }), soft = solidOf(color, 'cushion', { ...line, shadowAt: 0.26 }), rest = solidOf(color, 'back', { ...line, shadowAt: 0.26 }), feet = solidOf(wood, 'feet', line);
    const seam = mix(TONE[color][1], '#000000', 0.45);

    // The body below the cushion, with its own front panel.
    const base = extrude(plate(0.60, 0.150, 0.02), 0.565, 0.012).translate(0, 0.150, -0.0375);
    root.add(mesh(base, cloth), pen(cloth, [[-0.27, 0.098, 0.2455], [0, 0.094, 0.2455], [0.27, 0.098, 0.2455]], { out: [0, 0, 1], width: 0.0045, color: seam, taper: [0.06, 0.06] }));

    // Back: a thick pad that wraps round a little, higher in the middle, leaning.
    const lean = 0.16, pad: Field = block([0, 0, 0], [0.64, 0.74, 0.150], 0.070);
    const back = solid((x, y, zed) => {
      const h = y - 0.60, puff = 0.016 * Math.max(0, 1 - (x / 0.30) ** 2) * Math.max(0, 1 - (h / 0.36) ** 2);
      return pad(x, h - 0.045 * Math.max(0, 1 - (x / 0.32) ** 2) * Math.max(0, h / 0.37), zed + 0.190 + h * lean - 0.62 * x * x + (zed > -0.190 - h * lean ? -puff : 0));
    }, { min: [-0.36, 0.18, -0.46], max: [0.36, 1.06, 0.06], cell: 0.012 });
    root.add(mesh(back, rest));
    const front = new SurfaceProjector(back), behind = new SurfaceProjector(back, { facing: 180 });
    // Buttons in a diamond pattern. Each pulls the cloth in: short folds run out of it and fade.
    const buttons: P2[] = [[-0.135, 0.80], [0, 0.835], [0.135, 0.80], [-0.070, 0.665], [0.070, 0.665], [-0.135, 0.530], [0, 0.530], [0.135, 0.530]];
    for (const [x, y] of buttons) {
      const p = front.point(x, y)!;
      const b = mesh(new THREE.SphereGeometry(0.0135, 20, 14).scale(1, 1, 0.55), solidOf(color, 'buttons', { ...line, edge: 0.0050, shadowAt: 0.5 }));
      b.position.copy(p.position);
      b.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), p.normal);
      root.add(b, front.shape(swash([[x - 0.020, y + 0.018], [x + 0.002, y + 0.025], [x + 0.024, y + 0.014]], 0.013), dim(rest)));
      for (const [dx, dy] of [[-1, 1], [1, 1], [-1, -1], [1, -1]] as const) root.add(front.stroke([[x + dx * 0.011, y + dy * 0.013], [x + dx * (dy > 0 ? 0.021 : 0.018), y + dy * (dy > 0 ? 0.019 : 0.030)], [x + dx * (dy > 0 ? 0.032 : 0.032), y + dy * (dy > 0 ? 0.021 : 0.052)]], { host: rest, width: 0.0046, taper: [0, 0.9] }));
    }
    // Piping just inside the edge, light on the upper left, and the plain back sewn on.
    const edge = plate(0.545, 0.70, 0.09).getSpacedPoints(90).map((p): P2 => [p.x, 0.615 + p.y + 0.040 * Math.max(0, 1 - (p.x / 0.30) ** 2) * Math.max(0, p.y / 0.35)]);
    root.add(front.stroke(edge.filter(([, y]) => y > 0.40), { host: rest, width: 0.0048, taper: [0.05, 0.05] }));
    root.add(front.shape(swash([[-0.245, 0.62], [-0.243, 0.80], [-0.205, 0.895], [-0.110, 0.930]], 0.017, { peak: 0.6 }), lit(rest, 0.32)));
    root.add(behind.stroke(edge, { host: rest, width: 0.0048, closed: true }), behind.shape(swash([[0.10, 0.45], [0.13, 0.62], [0.11, 0.82]], 0.03), dim(rest)));

    // Seat cushion, puffed up in the middle, with piping all round.
    const sit: Field = block([0, 0, 0], [0.525, 0.120, 0.490], 0.042), cushion = solid((x, y, zed) => sit(x, y - (SEAT - 0.066) - 0.008 * Math.max(0, 1 - (x / 0.26) ** 2) * Math.max(0, 1 - ((zed - 0.030) / 0.25) ** 2) * Math.sign(y - SEAT + 0.066), zed - 0.036), { min: [-0.29, 0.16, -0.25], max: [0.29, 0.34, 0.35], cell: 0.011 });
    root.add(mesh(cushion, soft));
    const pillow = new SurfaceProjector(cushion), below = SEAT - 0.108, above = SEAT - 0.026;
    root.add(pillow.stroke([[-0.245, above], [0, above - 0.003], [0.245, above]], { host: soft, width: 0.0048, taper: [0.04, 0.04] }), pillow.stroke([[-0.245, below], [0, below - 0.003], [0.245, below]], { host: soft, width: 0.0048, taper: [0.04, 0.04] }));
    root.add(pillow.stroke([[-0.09, above - 0.006], [-0.075, above - 0.028], [-0.082, above - 0.044]], { host: soft, width: 0.0055, taper: [0, 0.8] }), pillow.stroke([[0.115, above - 0.006], [0.122, above - 0.030]], { host: soft, width: 0.0055, taper: [0, 0.8] }));
    root.add(pillow.shape(swash([[-0.225, SEAT - 0.050], [-0.10, SEAT - 0.046], [0.02, SEAT - 0.048]], 0.0095), lit(soft, 0.30)));

    // Arms: one outline, rolled over at the top, from front to back.
    const roll: P2 = [0.352, 0.448], rr = 0.082, outline = [[0.283, 0.085], [0.402, 0.085], [0.404, 0.24], [0.408, 0.345], ...arc(roll[0], roll[1], rr, -48, 200, 26), [0.283, 0.36]] as P2[];
    for (const s of [-1, 1]) {
      const shape = shapeOf(s > 0 ? outline : outline.map(([x, y]): P2 => [-x, y]).toReversed()), arm = extrude(shape, 0.605, 0.007).translate(0, 0, 0.005);
      root.add(mesh(arm, arms));
      const at = 0.3078;
      // The scroll on its front, a panel line that follows the edge, light on the roll.
      const spiral = Array.from({ length: 26 }, (_, i): P3 => { const a = (200 - i * 17.5) * (Math.PI / 180), r = 0.050 - 0.0014 * i; return [s * (roll[0] + r * Math.cos(a)), roll[1] + r * Math.sin(a), at]; });
      root.add(pen(arms, [[s * 0.306, 0.125, at], [s * 0.305, 0.30, at], [s * 0.304, 0.40, at], ...spiral], { out: [0, 0, 1], width: 0.0065, taper: [0.10, 0.30] }), pen(arms, [[s * 0.380, 0.125, at], [s * 0.381, 0.24, at], [s * 0.383, 0.340, at], [s * 0.392, 0.385, at]], { out: [0, 0, 1], width: 0.0050, taper: [0.15, 0.6] }));
      root.add(mesh(new THREE.SphereGeometry(0.0125, 20, 14).scale(1, 1, 0.6).translate(s * roll[0], roll[1], at), solidOf(color, 'buttons', { ...line, edge: 0.0050 })));
      root.add(put(mesh(new THREE.ShapeGeometry(sickle(rr - 0.018, 100, 165, 0.0105), 24), lit(arms, 0.42)), [s * roll[0], roll[1], at - 0.0002]));
      // Two folds where the cloth turns under the roll, on the outside.
      const outer = new SurfaceProjector(arm, { facing: s * 90 });
      for (const [zed, l] of [[0.14, 0.09], [-0.02, 0.06], [-0.17, 0.08]] as const) root.add(outer.stroke([[-s * zed, 0.375], [-s * zed - 0.006, 0.375 - l * 0.5], [-s * zed + 0.004, 0.375 - l]], { host: arms, width: 0.0055, taper: [0, 0.8] }));
      root.add(outer.shape(swash([[-0.22, 0.478], [-0.05, 0.482], [0.18, 0.478]], 0.012), lit(arms, 0.32)));
      // Feet: turned, thinner towards the ground.
      for (const zed of [0.235, -0.240]) root.add(mesh(lathe([[0, 0], [0.017, 0], [0.020, 0.006], [0.030, 0.052], [0.034, 0.062], [0.034, 0.092], [0, 0.092]]).translate(s * 0.335, 0, zed), feet));
    }

    if (blanket) {
      // Lies over the roll and hangs down on both sides. Stripes across, and a fringe.
      const s = 1, over = 0.0075, ring = (a: number): P2 => [roll[0] + (rr + over) * Math.cos(a), roll[1] + (rr + over) * Math.sin(a)], path: P2[] = [[0.268, 0.330], [0.266, 0.400], ...Array.from({ length: 15 }, (_, i) => ring(((186 - i * 14.5) * Math.PI) / 180)), [0.429, 0.385], [0.426, 0.300], [0.430, 0.215]];
      const curve = new THREE.SplineCurve(path.map(([x, y]) => new THREE.Vector2(x, y))), n = 60, z0 = -0.150, z1 = 0.130, wool = solidOf(['#f6ead2', '#d3bf9c'], 'blanket', { ...line, shadowAt: 0.22, casts: true });
      const p: number[] = [], index: number[] = [], m = 16, on = (u: number, v: number, lift = 0): THREE.Vector3 => {
        const q = curve.getPointAt(Math.min(1, Math.max(0, u))), t = curve.getTangentAt(Math.min(1, Math.max(0, u))), free = Math.max(0, u - 0.62) / 0.38, wave = 0.010 * free * Math.sin(v * 9.5);
        return new THREE.Vector3(s * (q.x - t.y * -1 * 0 + wave + lift * -t.y), q.y + lift * t.x - 0.010 * free * Math.sin(v * 3.2), z0 + (z1 - z0) * v + 0.012 * Math.sin(u * 5));
      };
      const sides: [number, number][] = [[0, 1], [0.006, -1]]; // a thin closed cloth, so that it can cast a shadow
      for (const [lift, way] of sides) for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
        p.push(...on(i / n, j / m, lift).toArray());
        if (i && j) { const first = way > 0 ? 0 : (n + 1) * (m + 1), c = first + i * (m + 1) + j, b = c - m - 1; index.push(...(way > 0 ? [b - 1, c, b, b - 1, c - 1, c] : [b - 1, b, c, b - 1, c, c - 1])); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      g.setIndex(index);
      g.computeVertexNormals();
      root.add(mesh(g, wool));
      const outOf = (u: number, v: number): THREE.Vector3 => on(u, v + 0.02).sub(on(u, v - 0.02)).cross(on(Math.min(1, u + 0.01), v).sub(on(Math.max(0, u - 0.01), v))).normalize();
      for (const [v, w, tone] of [[0.14, 0.026, TONE.coral[0]], [0.27, 0.010, TONE.yellow[0]], [0.73, 0.010, TONE.yellow[0]], [0.86, 0.026, TONE.coral[0]]] as const) {
        const way = Array.from({ length: 50 }, (_, i) => i / 49), pts = way.map((u) => on(u, v, 0.0062)), up = way.map((u) => outOf(u, v)), flip = up[25]!.y < 0 ? -1 : 1;
        root.add(band(pts, up.map((q) => q.multiplyScalar(flip)), w, tint(wool, tone)));
      }
      for (let j = 0; j < 12; j++) { const a = on(1, (j + 0.5) / 12, 0.003); root.add(pen(wool, [[a.x, a.y + 0.004, a.z], [a.x + 0.002, a.y - 0.014, a.z + 0.002], [a.x, a.y - 0.032, a.z + (j % 2 ? 0.004 : -0.003)]], { width: 0.0085, taper: [0, 0.25] }), pen(wool, [[a.x + 0.0005, a.y + 0.003, a.z], [a.x + 0.0025, a.y - 0.014, a.z + 0.002], [a.x + 0.0005, a.y - 0.029, a.z + (j % 2 ? 0.004 : -0.003)]], { width: 0.0040, taper: [0, 0.2], color: '#f6ead2' })); }
    }
    root.add(footShadow(plate(0.90, 0.72, 0.12), [0.012, -0.02], 0.2), group());
    return {
      root,
      contacts: {
        seat: { at: marker(root, [0, SEAT, 0.075], [-90, 0]) },
        armL: { at: marker(root, [roll[0], roll[1] + rr, 0.16], [-90, 0]), area: [0.03, 0.10] },
        armR: { at: marker(root, [-roll[0], roll[1] + rr, 0.16], [-90, 0]), area: [0.03, 0.10] },
        back: { at: marker(root, [0, 0.97, -0.255]), area: [0.18, 0] },
      },
    };
  },
});
