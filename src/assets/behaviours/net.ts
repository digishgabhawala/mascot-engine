import * as THREE from 'three';
import { wrap, z, type HandAt, type Side } from '../../engine/kit.ts';
import { ACCENT } from '../../drawings/index.ts';
import { extrude } from '../../shapes/index.ts';
import { band, decal, dim, group, lit, mesh, pen, put, shapeOf, swash, tint, type P2, type P3 } from '../finish.ts';
import { footShadow, mix, solidOf } from '../looks.ts';
import { behaviour } from './behaviour.ts';

const RAD = Math.PI / 180;
/** Half the width and height of the hoop, and how high its middle is when the handle stands. */
const rx = 0.150, ry = 0.180, hoopY = 0.812;

/** One side of a jigsaw piece, from corner to corner along +x. `knob`: 1 = it bulges out, -1 = it is hollow. */
function side(a: number, knob: number): P2[] {
  const n = a * 0.115, h = a * 0.215 * knob;
  const c = new THREE.CurvePath<THREE.Vector2>(), v = (x: number, y: number) => new THREE.Vector2(x, y);
  c.add(new THREE.CubicBezierCurve(v(-a / 2, 0), v(-a * 0.30, -h * 0.06), v(-n * 1.9, -h * 0.10), v(-n * 0.95, h * 0.10)));
  c.add(new THREE.CubicBezierCurve(v(-n * 0.95, h * 0.10), v(-n * 0.55, h * 0.30), v(-n * 1.75, h * 0.45), v(-n * 1.45, h * 0.86)));
  c.add(new THREE.CubicBezierCurve(v(-n * 1.45, h * 0.86), v(-n * 1.0, h * 1.36), v(n * 1.0, h * 1.36), v(n * 1.45, h * 0.86)));
  c.add(new THREE.CubicBezierCurve(v(n * 1.45, h * 0.86), v(n * 1.75, h * 0.45), v(n * 0.55, h * 0.30), v(n * 0.95, h * 0.10)));
  c.add(new THREE.CubicBezierCurve(v(n * 0.95, h * 0.10), v(n * 1.9, -h * 0.10), v(a * 0.30, -h * 0.06), v(a / 2, 0)));
  return c.curves.flatMap((k, i) => k.getPoints(10).slice(i ? 1 : 0)).map((p) => [p.x, p.y] as const);
}
/** Outline of a piece `a` wide. `knobs`: top, left, bottom, right. */
const jigsaw = (a: number, knobs: readonly number[]): P2[] => knobs.flatMap((k, i) => side(a, k).toReversed().slice(0, -1).map(([x, y]): P2 => {
  const t = i * 90 * RAD, px = x, py = y + a / 2;
  return [px * Math.cos(t) - py * Math.sin(t), px * Math.sin(t) + py * Math.cos(t)];
}));

export default behaviour({
  says: 'The bag of a hand net, and jigsaw pieces that fall into it. It also puts the net into both fists.',
  settings: z.strictObject({
    /** Name of an earlier group: handle and hoop, built upright. */
    net: z.string(),
    /** Look of the cloth. */
    look: z.string(),
    held: z.boolean(), upper: z.enum(['L', 'R']), pieces: z.int().min(0).max(5), caught: z.boolean(),
    /** How far the pieces have come, in rounds, and how far the bag trails, -1 to 1. */
    fall: z.number(), swing: z.number(),
  }),
  looks: ['look'],
  create({ net: name, look: fabric, held, upper, pieces, caught, fall, swing }, { look, part }) {
    // The bag: cloth sewn to the hoop. It narrows to a round end, hangs, and trails when the net moves.
    const root = new THREE.Group(), net = part(name)!, cloth = look(fabric), bag = mesh(new THREE.BufferGeometry(), cloth), seams = new THREE.Group();
    net.add(bag, seams);
    const down = new THREE.Vector3(0, -1, 0), deep = 0.330;
    /** `u` round the hoop in degrees, `v` from the hoop (0) to the tip (1). `down` is where things fall, as the net sees it. */
    const at = (u: number, v: number, lean: number, target = new THREE.Vector3()): THREE.Vector3 => {
      const a = u * RAD, k = Math.sqrt(Math.max(0, 1 - v ** 2.6)) * (1 - 0.30 * v), fold = 1 + 0.050 * Math.sin(3 * a + 0.8) * Math.sin(Math.PI * Math.min(1, v * 1.2));
      target.set((rx - 0.004) * Math.cos(a) * k * fold, (ry - 0.004) * Math.sin(a) * k * fold, -deep * (v - 0.10 * v * v));
      // It sags towards the ground, more so near the tip, and swings to the side.
      const sag = deep * 0.62 * v ** 1.5, across = lean * deep * 0.55 * v ** 1.6;
      return target.addScaledVector(down, sag).add(new THREE.Vector3(across, 0, 0)).add(new THREE.Vector3(0, hoopY, 0));
    };
    const thread = tint(cloth, mix(cloth.options.shade!, '#6d9db0', 0.30));
    const normalAt = (u: number, v: number, lean: number): THREE.Vector3 => at(u + 1, v, lean).sub(at(u - 1, v, lean)).cross(at(u, Math.min(1, v + 0.01), lean).sub(at(u, Math.max(0, v - 0.01), lean))).negate().normalize();
    const shapeBag = (lean: number): void => {
      const nu = 72, nv = 26, position: number[] = [], index: number[] = [], p = new THREE.Vector3();
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        at((i / nu) * 360, 1 - (1 - j / nv) ** 1.5, lean, p);
        position.push(p.x, p.y, p.z);
        if (i && j) { const c = j * (nu + 1) + i, b = c - nu - 1; index.push(b - 1, b, c - 1, b, c, c - 1); }
      }
      bag.geometry.dispose();
      bag.geometry = new THREE.BufferGeometry();
      bag.geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
      bag.geometry.setIndex(index.reverse());
      bag.geometry.computeVertexNormals();
      for (const s of seams.children) (s as THREE.Mesh).geometry.dispose();
      seams.clear();
      // A soft wide mesh, in the colour of the cloth, and three black folds that run out from the hoop.
      const out = (q: THREE.Vector3): THREE.Vector3 => { const c = at(0, 0.45, lean); return q.clone().sub(new THREE.Vector3(c.x - rx * 0.6, c.y, q.z * 0.6)); };
      const step = 24, rise = 0.88;
      for (const way of [1, -1]) for (let u = 0; u < 360; u += step) {
        const way2 = Array.from({ length: 30 }, (_, i) => { const v = 0.01 + (i / 29) * rise; return { p: at(u + way * v * 88, v, lean), n: normalAt(u + way * v * 88, v, lean) }; }), path = way2.map((q) => q.p);
        seams.add(band(path, way2.map((q) => q.n), 0.0030, thread), band(path, way2.map((q) => q.n.clone().negate()), 0.0030, thread));
      }
      for (const [u, v0, v1, turn] of [[196, 0.05, 0.62, 10], [238, 0.10, 0.70, 6], [318, 0.06, 0.50, -8], [20, 0.06, 0.55, 6], [150, 0.10, 0.5, 8]] as const) seams.add(pen(cloth, Array.from({ length: 14 }, (_, i) => { const t = i / 13; return at(u + turn * t, v0 + (v1 - v0) * t, lean).toArray() as P3; }), { out, width: 0.0058, taper: [0.12, 0.7] }));
    };

    // The pieces belong to the air, not to the net, so they fall straight down.
    const a = 0.098, tones = [ACCENT.blue, ACCENT.coral, ACCENT.yellow, ACCENT.teal, ACCENT.violet], knobs = [[1, 1, -1, -1], [1, -1, -1, 1], [-1, 1, 1, -1], [1, -1, 1, -1], [-1, -1, 1, 1]];
    const piece = (i: number): THREE.Group => {
      const look = solidOf([tones[i]!, mix(tones[i]!, '#1b2440', 0.30)], `piece ${i}`, { outline: 0.0092, edge: 0.0055, inside: 0.25 }), shape = jigsaw(a, knobs[i]!), g = group(mesh(extrude(shapeOf(shape), 0.020, 0.003), look));
      for (const s of [0, 180]) g.add(put(group(decal(swash([[-a * 0.40, -a * 0.18], [-a * 0.405, a * 0.24], [-a * 0.34, a * 0.40]], 0.0062), lit(look, 0.6), [0, 0, 0.0102]), decal(swash([[a * 0.34, -a * 0.40], [a * 0.405, -a * 0.30], [a * 0.41, a * 0.20]].map(([x, y]) => [x!, y!] as const), 0.0060), dim(look), [0, 0, 0.0102])), [0, 0, 0], [0, s, 0]));
      return g;
    };
    const air = new THREE.Group(), falling = Array.from({ length: pieces }, (_, i) => piece(i)), inside = piece((pieces + (pieces ? 0 : 1)) % 5);
    root.add(air);
    air.add(...falling);
    if (caught) net.add(inside);
    const mouth = new THREE.Vector3(), aim = new THREE.Vector3(0, 1, 0);
    const state = { fall, swing };
    const settle = (): void => {
      // Which way is down for the net, how it lies in the hands.
      net.updateMatrix();
      down.set(0, -1, 0).applyQuaternion(net.quaternion.clone().invert());
      shapeBag(state.swing);
      const low = at(270, 0.60, state.swing), high = at(90, 0.60, state.swing);
      inside.position.copy(low).lerp(high, 0.46).add(new THREE.Vector3(0, 0, 0.045));
      inside.rotation.set(-0.15, 0.1, 0.5);
      inside.scale.setScalar(0.92);
      mouth.set(0, hoopY, 0).applyMatrix4(net.matrix);
      aim.set(0, 0, 1).applyQuaternion(net.quaternion);
      falling.forEach((g, i) => {
        const gone = wrap(state.fall + 0.32 + i * 0.618, 1), up = 0.52 * (1 - gone) + 0.02, side = [-1, 0.5, 1, -0.4, 0.1][i]! * (0.050 + 0.100 * (1 - gone));
        g.position.copy(mouth).addScaledVector(aim, 0.075 + 0.03 * (i % 3)).add(new THREE.Vector3(side, up, 0));
        g.rotation.set(0.25 * Math.sin(6.28 * gone + i), 0.45 * Math.sin(6.28 * gone + i * 2), (i * 74 + 140 * gone) * RAD);
        g.scale.setScalar(Math.max(0.001, Math.min(1, gone / 0.06, (1 - gone) / 0.05)));
      });
    };
    const shade = footShadow([0.040, 0.030], [0.004, 0.004]);
    root.add(shade);
    if (!held) { net.rotation.set(-6 * RAD, 16 * RAD, 16 * RAD); net.position.y = 0.005; }
    settle();

    return {
      root,
      change(now) { state.fall = now.fall; state.swing = now.swing; settle(); },
      ...(held ? {
        follow({ L, R }: Record<Side, HandAt>) {
          shade.visible = false;
          const [low, high] = upper === 'L' ? [R.at, L.at] : [L.at, R.at], along = high.clone().sub(low).normalize();
          // The hoop opens upwards and to the front, as far as the handle allows.
          const face = new THREE.Vector3(0, 0.55, 1).normalize(), across = along.clone().cross(face).normalize();
          net.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(across, along, across.clone().cross(along)));
          net.position.copy(low).addScaledVector(along, -0.105);
          settle();
        },
      } : {}),
    };
  },
});
