import * as THREE from 'three';
import { defineProp, z } from '../engine/kit.ts';
import { extrude, lathe, tube } from '../shapes/index.ts';
import { decal, dim, flow, lit, mesh, pen, put, shapeOf, sickle, type P2, type P3 } from './parts/finish.ts';
import { footShadow, marker, solidOf } from './parts/looks.ts';

const RAD = Math.PI / 180;

/** Pocket compass with a lid: round case, ring on top, a star on the dial and a needle in two colours. The dial faces +Z. */
export default defineProp({
  id: 'compass',
  options: z.strictObject({
    /** `leaning`: on a table or the ground, propped up by its open lid. `held`: upright for a hand, lid folded away behind it. */
    state: z.enum(['leaning', 'held']).default('leaning'),
    /** Where the red end points, in degrees with the clock: 0 = up, 90 = right. */
    needle: z.number().default(28),
    color: z.enum(['yellow', 'steel', 'coral', 'blue']).default('yellow'),
    /** Across, in metres. 0.18 for the hand or a table; 0.5 as a big sign beside him. */
    size: z.number().min(0.14).max(0.6).default(0.18),
  }),
  moving: ['needle'],
  create({ state, needle, color, size }) {
    const root = new THREE.Group(), r = size / 2, thick = r * 0.36, thin = size < 0.3 ? 0.0110 : 0.0140, line = { outline: thin, edge: thin / 2, fold: thin / 2 };
    const metal = solidOf(color, 'case', { ...line, shadowAt: 0.25 }), face = solidOf('cream', 'dial', { ...line, shadowAt: -1 }), fine = { outline: thin * 0.5, edge: thin * 0.42, fold: 'none' as const, inside: 0.25 }, red = solidOf('red', 'needle red', { ...fine, shadowAt: -1 }), slate = solidOf('slate', 'needle grey', { ...fine, shadowAt: -1 }), pin = solidOf('steel', 'pin', { ...fine, inside: 0.5 }), ring = solidOf(color === 'steel' ? 'slate' : 'steel', 'ring', { ...line, outline: thin * 0.72, inside: 0.25 });
    const body = new THREE.Group(), front = thick / 2, floor = front - r * 0.10;

    // The case: a round body with a flat rim that stands above the dial.
    const side = flow([[r * 0.95, front], [r * 0.985, front - r * 0.015], [r, front - r * 0.06], [r, -front + r * 0.07], [r * 0.985, -front + r * 0.02], [r * 0.94, -front]], 28);
    body.add(mesh(lathe([[r * 0.80, floor], [r * 0.80, front], ...side, [0, -front]].toReversed() as P2[]).rotateX(Math.PI / 2), metal));
    body.add(put(mesh(new THREE.CircleGeometry(r * 0.80, 64), face), [0, 0, floor + 0.0003]));

    // Dial: a tick for each of 24 directions, a red mark for the top, and a star with a light and a dark half to each point.
    const at = floor + 0.0006, dark = '#5b687c';
    for (let i = 0; i < 24; i++) {
      const a = i * 15 * RAD, long = i % 6 === 0 ? 0.13 : i % 3 === 0 ? 0.10 : 0.06;
      if (i) body.add(pen(face, [[r * 0.74 * Math.sin(a), r * 0.74 * Math.cos(a), at], [r * (0.74 - long) * Math.sin(a), r * (0.74 - long) * Math.cos(a), at]], { out: [0, 0, 1], width: (i % 3 ? 0.0030 : 0.0045) * Math.sqrt(size / 0.18), taper: [0, 0], color: dark }));
    }
    body.add(decal(shapeOf([[-r * 0.075, r * 0.75], [r * 0.075, r * 0.75], [0, r * 0.60]]), solidOf('red', 'dial', { shadowAt: -1 }), [0, 0, at]));
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) {
      const long = r * 0.52, half = shapeOf([[0, 0], [0, long], [s * r * 0.105, r * 0.105]]);
      body.add(put(decal(half, solidOf(s < 0 ? ['#d8dde4', '#c3cad3'] : ['#a9b4c2', '#97a3b2'], 'dial', { shadowAt: -1 })), [0, 0, at + 0.0002], [0, 0, i * 90]));
    }

    // Needle, a little above the dial, on a pin.
    const turning = put(new THREE.Group(), [0, 0, floor + r * 0.055]), half = (s: number) => extrude(shapeOf([[-r * 0.115, 0], [0, s * r * 0.64], [r * 0.115, 0]].map(([x, y]) => [x! * s, y!] as const)), r * 0.035, 0.0008);
    turning.add(mesh(half(1), red), mesh(half(-1), slate));
    body.add(turning, put(mesh(lathe([[r * 0.085, 0], [r * 0.085, r * 0.03], [r * 0.05, r * 0.055], [0, r * 0.06]]).rotateX(Math.PI / 2), pin), [0, 0, floor + r * 0.05]));

    // Light on the glass and on the rim, shade on the rim. The rest of the case is left to the engine.
    body.add(decal(sickle(r * 0.66, 112, 158, r * 0.10), lit(face, 0.9, 2), [0, 0, at + 0.0006]));
    body.add(decal(sickle(r * 0.885, 98, 172, r * 0.070), lit(metal, 0.65), [0, 0, front + 0.0004]), decal(sickle(r * 0.885, -80, 8, r * 0.085), dim(metal), [0, 0, front + 0.0004]));

    // On top: a round knob, and the ring to hang it by.
    body.add(put(mesh(lathe([[0, 0], [r * 0.12, 0], [r * 0.12, r * 0.06], ...flow([[r * 0.17, r * 0.08], [r * 0.19, r * 0.14], [r * 0.17, r * 0.20], [r * 0.09, r * 0.235], [0, r * 0.24]], 16)]), metal), [0, r * 0.95, 0]));
    const loop: P3[] = Array.from({ length: 24 }, (_, i) => [Math.sin((i / 24) * Math.PI * 2) * r * 0.25, r * 1.36 + Math.cos((i / 24) * Math.PI * 2) * r * 0.25, 0]);
    body.add(mesh(tube(loop, Math.max(0.0058, r * 0.062), { closed: true }), ring));

    // The lid hangs on a hinge below the knob and folds back.
    const lid = put(new THREE.Group(), [0, r * 0.90, -front - r * 0.03]), cover = put(new THREE.Group(), [0, -r * 0.90, 0]);
    cover.add(mesh(lathe([[0, 0], ...flow([[r * 0.96, 0], [r * 0.995, r * 0.03], [r * 0.97, r * 0.09], [r * 0.6, r * 0.13], [0, r * 0.15]], 24)]).rotateX(-Math.PI / 2), solidOf(color, 'lid', { ...line, shadowAt: 0.25 })));
    // A little smaller than the case, so that its edge never doubles the outline.
    cover.scale.setScalar(0.95);
    lid.add(cover, put(mesh(new THREE.CylinderGeometry(r * 0.045, r * 0.045, r * 0.30, 20).rotateZ(Math.PI / 2), pin), [0, 0, r * 0.01]));
    body.add(lid);

    if (state === 'leaning') {
      // The case leans back, the lid stands behind it like the leg of an easel.
      const lean = 16;
      lid.rotation.x = 34 * RAD;
      put(body, [0, r * Math.cos(lean * RAD) + front * Math.sin(lean * RAD) * 0.6, 0], [-lean, 0, 0]);
      root.add(footShadow([r * 0.95, r * 0.75], [r * 0.06, -r * 0.45]));
    } else put(body, [0, r, 0]);
    root.add(body);

    const change = (now: { needle: number }) => { turning.rotation.z = -now.needle * RAD; };
    change({ needle });
    // In the hand: the fist closes round the lower rim, thumb in front.
    const grip = new THREE.Object3D();
    grip.position.set(r * 0.62, -r * 0.62, 0);
    grip.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, -1), new THREE.Vector3(Math.SQRT1_2, Math.SQRT1_2, 0), new THREE.Vector3(Math.SQRT1_2, -Math.SQRT1_2, 0)));
    body.add(grip);
    return { root, grip, change, contacts: { glass: { at: marker(body, [0, 0, front]), area: [r * 0.5, r * 0.5] }, rim: { at: marker(body, [r, 0, 0], [0, 90]) } } };
  },
});
