import * as THREE from 'three';
import { defineProp, z } from '../engine/kit.ts';
import { ACCENT, arc } from '../drawings/index.ts';
import { SurfaceProjector, extrude, lathe, roundedBox, tube } from '../shapes/index.ts';
import { decal, dim, flow, group, lit, mesh, pen, put, shapeOf, sickle, swash, tint, type P2 } from './parts/finish.ts';
import { TONE, footShadow, marker, solidOf } from './parts/looks.ts';

const LINE = 0.0115;
const METAL = { brass: ['#e9b14a', '#b27a24'], steel: TONE.steel, slate: TONE.slate } as const;

/** Balance on a wooden foot, its front towards +Z. The beam tips, and the pans hang straight down from it. */
export default defineProp({
  id: 'scales',
  options: z.strictObject({
    /** Which side is heavier: -1 = the left one in the picture, 0 = level, 1 = the right one. */
    tip: z.number().min(-1.2).max(1.2).default(-0.6),
    metal: z.enum(['brass', 'steel', 'slate']).default('brass'),
    /** What lies in the pans, as seen from the front. */
    left: z.enum(['weights', 'block', 'coins', 'ball', 'none']).default('weights'),
    right: z.enum(['weights', 'block', 'coins', 'ball', 'none']).default('block'),
    wood: z.enum(['walnut', 'oak', 'birch']).default('walnut'),
  }),
  moving: ['tip'],
  create({ tip, metal, left, right, wood }) {
    const root = new THREE.Group(), high = 0.405, reach = 0.200, line = { outline: LINE, edge: 0.0058, fold: 0.0058 };
    const brass = solidOf(METAL[metal], 'metal', line), plinth = solidOf(wood, 'foot', line), pan = solidOf('steel', 'pan', { ...line, shadowAt: 0.3 });

    // Foot in two steps, with a line of grain and light on the front edge.
    root.add(mesh(lathe([[0, 0], [0.108, 0], [0.112, 0.006], [0.112, 0.022], [0.106, 0.028], [0, 0.028]]), plinth), mesh(lathe([[0, 0.028], [0.078, 0.028], [0.080, 0.032], [0.076, 0.044], [0.050, 0.050], [0, 0.050]]), solidOf(wood, 'foot step', line)));
    root.add(footShadow([0.150, 0.130], [0.010, 0.008]));
    // Turned column: a bulb at the bottom, a slim waist, a ring, and the fork that carries the beam.
    const column = lathe([[0, 0.048], ...flow([[0.034, 0.048], [0.0365, 0.054], [0.030, 0.061], [0.019, 0.068]], 10), ...flow([[0.0195, 0.070], [0.0265, 0.084], [0.0275, 0.098], [0.0205, 0.122], [0.0140, 0.150], [0.0120, 0.205], [0.0115, 0.260], [0.0130, high - 0.090]], 44), [0.021, high - 0.084], [0.021, high - 0.074], [0.013, high - 0.068], [0.013, high - 0.020], [0, high - 0.020]]);
    root.add(mesh(column, brass));
    for (const [x, y0, y1, w] of [[-0.0135, 0.082, 0.112, 0.010], [-0.0055, 0.160, 0.290, 0.0055]] as const) root.add(decal(swash([[x, y0], [x - 0.001, (y0 + y1) / 2], [x, y1]], w), lit(brass, 0.62), [0, 0, Math.sqrt(0.026 ** 2 - 0.0135 ** 2) * (w > 0.008 ? 1 : 0.49)]));
    for (const y of [0.0655, high - 0.066]) root.add(pen(brass, arc(0, 0, y < 0.1 ? 0.0215 : 0.0135, 0, 360, 24).map(([x, zed]) => [x, y, zed] as const), { width: 0.0036, closed: true, taper: [0, 0] }));

    // A small scale behind the needle, so that a slight tip can be read.
    const plate = new THREE.Shape([...arc(0, 0, 0.074, 226, 314, 20), ...arc(0, 0, 0.034, 314, 226, 20)].map(([x, y]) => new THREE.Vector2(x, y)));
    const dial = put(new THREE.Group(), [0, high, 0.011]), ivory = solidOf('cream', 'dial', line);
    dial.add(mesh(extrude(plate, 0.006, 0.0015), ivory));
    for (const a of [236, 253, 270, 287, 304]) { const [x, y] = arc(0, 0, 1, a, a, 1)[0]!; dial.add(pen(ivory, [[x * 0.066, y * 0.066, 0.0032], [x * (a === 270 ? 0.054 : 0.058), y * (a === 270 ? 0.054 : 0.058), 0.0032]], { out: [0, 0, 1], width: 0.0034, taper: [0, 0], color: '#6b5a44' })); }
    root.add(dial);

    // The beam is a drawn curve: strong in the middle, thin and curled up at the ends.
    const beam = new THREE.Group();
    beam.position.set(0, high, 0);
    const over: P2[] = [[0, 0.026], [0.050, 0.019], [0.110, 0.0125], [0.165, 0.0100], [reach - 0.012, 0.0110], [reach, 0.0115]], below: P2[] = [[reach, -0.0055], [reach - 0.012, -0.004], [0.165, -0.0025], [0.110, -0.0035], [0.050, -0.010], [0, -0.016]];
    const curve = (p: P2[]) => new THREE.SplineCurve(p.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(40), one = curve(over), two = curve(below);
    const outline = [...one, ...two, ...two.toReversed().slice(1).map((p) => new THREE.Vector2(-p.x, p.y)), ...one.toReversed().slice(0, -1).map((p) => new THREE.Vector2(-p.x, p.y))];
    beam.add(mesh(extrude(new THREE.Shape(outline), 0.017, 0.004), brass));
    for (const s of [-1, 1]) {
      beam.add(mesh(new THREE.SphereGeometry(0.0125, 24, 16).translate(s * (reach + 0.004), 0.004, 0), brass));
      beam.add(decal(swash([[s * 0.030, 0.0145], [s * 0.090, 0.0085], [s * 0.160, 0.0055]], 0.0062), lit(brass, 0.6), [0, 0, 0.0088]));
      beam.add(decal(swash([[s * 0.026, -0.0075], [s * 0.080, -0.0030], [s * 0.140, 0.0002]], 0.0058), dim(brass), [0, 0, 0.0088]));
      // A pierced heart in each arm keeps the beam from being a plain bar.
      beam.add(decal(new THREE.Shape(new THREE.EllipseCurve(s * 0.040, 0.0045, 0.0085, 0.0052, 0, Math.PI * 2).getPoints(24)), tint(brass, METAL[metal][1], 2), [0, 0, 0.0088]));
    }
    // The knob in the middle, and the needle that hangs from it over the dial.
    const knob = solidOf(METAL[metal], 'knob', line);
    beam.add(mesh(lathe([[0, -0.018], [0.0235, -0.018], [0.0235, 0.016], [0.020, 0.0195], [0, 0.0205]]).rotateX(Math.PI / 2), knob));
    beam.add(decal(sickle(0.0145, 105, 200, 0.0060), lit(knob, 0.65), [0, 0, 0.0208]));
    beam.add(mesh(extrude(shapeOf([[-0.0085, -0.012], [0.0085, -0.012], [0.0022, -0.064], [-0.0022, -0.064]]), 0.004).translate(0, 0, 0.0175), solidOf('red', 'needle', { ...line, edge: 0.0036, inside: 0.1, shadowAt: -1 })));
    // A ring on top to lift it by.
    beam.add(mesh(new THREE.TorusGeometry(0.0195, 0.0062, 14, 40).translate(0, 0.045, 0), solidOf(METAL[metal], 'ring', { ...line, inside: 0.25 })));
    root.add(beam);

    const wire = solidOf('dark', 'chain', { outline: 0.0068, edge: 0.0045, fold: 0.0045, inside: 0.5 });
    const drop = 0.180, r = 0.082, bowl = lathe([[0, -0.034], ...flow([[0.012, -0.034], [0.036, -0.0305], [0.058, -0.0195], [0.074, -0.005], [r, 0.0045]], 26), [r - 0.004, 0.005], ...flow([[0.068, -0.006], [0.046, -0.019], [0.018, -0.0265]], 14), [0, -0.027]]);
    const shine = new SurfaceProjector(bowl, { kind: 'round', radius: 0.066 }), hangers = ([-1, 1] as const).map((s) => {
      const hang = new THREE.Group();
      hang.add(mesh(new THREE.TorusGeometry(0.0075, 0.0026, 10, 24).translate(0, -0.012, 0), wire));
      for (const a of [30, 150, 270]) { const [x, zed] = arc(0, 0, r - 0.004, a, a, 1)[0]!; hang.add(mesh(tube([[0, -0.018, 0], [x, -drop + 0.004, zed]], 0.0021, { sides: 8 }), wire)); }
      const dish = new THREE.Group();
      dish.position.y = -drop;
      dish.add(mesh(bowl, pan), shine.shape(swash([[-0.075, -0.0125], [-0.052, -0.0190], [-0.022, -0.0235]], 0.0060), lit(pan, 0.8)), shine.shape(swash([[-0.050, -0.0285], [0.010, -0.0245], [0.085, -0.0085]], 0.0085), dim(pan)));
      const load = cargo(s < 0 ? left : right);
      load.position.y = -0.024;
      dish.add(load);
      hang.add(dish);
      root.add(hang);
      return { hang, dish, s };
    });
    const change = (now: { tip: number }): void => {
      const a = -now.tip * 0.235;
      beam.rotation.z = a;
      for (const { hang, s } of hangers) hang.position.set(s * (reach + 0.004) * Math.cos(a) - 0.004 * Math.sin(a), high + s * (reach + 0.004) * Math.sin(a) + 0.004 * Math.cos(a), 0);
    };
    change({ tip });
    const rimOf = (s: 1 | -1): THREE.Object3D => marker(hangers[s < 0 ? 0 : 1]!.dish, [s * r, 0, 0], [0, s * 90]);
    // Carried by the column, just under the ring: the fist closes round it, thumb up.
    const grip = marker(root, [0, 0.215, 0], [0, 180]);
    return {
      root, grip, change,
      contacts: {
        // Hands steady the pans from outside, by the rim, or lay something in.
        left: { at: rimOf(-1) }, right: { at: rimOf(1) },
        ring: { at: marker(beam, [0, 0.045, 0]) },
        ...Object.fromEntries(hangers.map(({ dish, s }) => [s < 0 ? 'inLeft' : 'inRight', { at: marker(dish, [0, 0.045, 0], [-90, 0]), area: [0.03, 0.03] as const }])),
        // A palm under a pan carries it.
        ...Object.fromEntries(hangers.map(({ dish, s }) => [s < 0 ? 'underLeft' : 'underRight', { at: marker(dish, [0, -0.040, 0], [90, 0]) }])),
      },
    };

    /** What lies in a pan, standing on y = 0. */
    function cargo(what: typeof left): THREE.Group {
      const g = new THREE.Group(), l = { outline: LINE, edge: 0.0055 };
      if (what === 'weights') for (const [x, zed, k] of [[-0.022, 0.004, 1.16], [0.027, 0.010, 0.86]] as const) {
        const look = solidOf(k > 1 ? 'slate' : 'terracotta', `weight ${k}`, l), w = mesh(lathe([[0, 0], [0.024, 0], [0.026, 0.004], [0.023, 0.040], [0.018, 0.045], [0.008, 0.047], [0.007, 0.053], [0.012, 0.059], [0.012, 0.066], [0.007, 0.071], [0, 0.072]]).scale(k, k, k), look);
        w.position.set(x, 0, zed);
        g.add(w, decal(swash([[x - 0.013 * k, 0.010 * k], [x - 0.0125 * k, 0.024 * k], [x - 0.011 * k, 0.038 * k]], 0.0055), lit(look, 0.45), [0, 0, zed + 0.0212 * k]));
      } else if (what === 'block') {
        const look = solidOf('blue', 'block', l), b = put(new THREE.Group(), [0, 0.031, 0.002], [0, -24, 0]);
        b.add(mesh(roundedBox(0.062, 0.062, 0.062, 0.006), look));
        for (const turn of [0, 90, 180, 270]) b.add(put(group(decal(new THREE.Shape(new THREE.EllipseCurve(0, 0, 0.0165, 0.0165, 0, Math.PI * 2).getPoints(32)), tint(look, ACCENT.yellow), [0, 0, 0.0313])), [0, 0, 0], [0, turn, 0]));
        g.add(b);
      } else if (what === 'coins') {
        for (const [x, zed, n] of [[-0.026, 0.004, 5], [0.028, 0.000, 3]] as const) for (let i = 0; i < n; i++) g.add(mesh(new THREE.CylinderGeometry(0.0265, 0.0265, 0.0105, 40).translate(x + ((i * 7) % 3) * 0.0012, 0.006 + i * 0.0110, zed), solidOf('yellow', `coin ${x} ${i}`, { ...l, edge: 0.0042 })));
      } else if (what === 'ball') {
        const look = solidOf('coral', 'ball', l);
        g.add(mesh(new THREE.SphereGeometry(0.036, 40, 28).translate(0, 0.034, 0), look), decal(sickle(0.022, 110, 175, 0.008), lit(look, 0.6), [0, 0.034, 0.028]));
      }
      return g;
    }
  },
});
